import { type Code, CODES, keyOf, type Market, OUR_CONTRACTS, type Source, USDC } from "./assets";
import { heldStory } from "./held";
import { isNotFound, list } from "./horizon";
import { fromUnits, toUnits } from "./money";
import { byDomain, type Network } from "./networks";
import { readValue } from "./scval";

export type Sold = { code: Source; amount: string };
/** One line in Activity. Everything here is read from the ledger, not from our own records. */
export type Entry = {
  kind: "pay" | "add" | "receive" | "unsent" | "back";
  hash: string;
  /** For payments to another network: the first transaction, which sold the bonds. */
  saleHash?: string;
  at: string;
  /** Dollars, when the ledger states them. XLM and bonds are valued later, at today's price. */
  usd?: string;
  /** Set when XLM was delivered instead of USDC. */
  xlm?: string;
  /** Set when USDC was kept on Stellar for them to collect. The number of the operation that did it. */
  heldBy?: string;
  /** This payment opened the other person's account. */
  opened?: boolean;
  to?: string;
  from?: string;
  /** Recipient on another network, as 32 bytes in hex. */
  remote?: string;
  network: Network;
  /** What was sold, or for "add" and bonds received, what came in. */
  sold: Sold[];
};

export type Row = {
  id?: string;
  type: string;
  transaction_hash: string;
  created_at: string;
  paging_token?: string;
  source_account?: string;
  from?: string;
  to?: string;
  /** The full address that was paid, when it carries a number. */
  to_muxed?: string;
  amount?: string;
  source_amount?: string;
  asset_type?: string;
  asset_code?: string;
  asset_issuer?: string;
  source_asset_code?: string;
  source_asset_issuer?: string;
  funder?: string;
  account?: string;
  starting_balance?: string;
  asset?: string;
  claimants?: { destination: string }[];
  claimant?: string;
  balance_id?: string;
  parameters?: { value: string; type: string }[];
  /** What a contract call moved, token by token. */
  asset_balance_changes?: {
    type: string;
    from?: string;
    to?: string;
    amount: string;
    asset_code?: string;
    asset_issuer?: string;
  }[];
};
/** Stellar's own faucet. What it gives is for network fees, not a payment from someone. */
const FRIENDBOT = "GAIH3ULLFQ4DGSECF2AR555KZ4KNDGEKN4AFI4SU2M7B43MGK3QJZNSR";
const sum = (a: string[]) => fromUnits(a.reduce((t, x) => t + toUnits(x), 0n));

/** Reads a call to our contract's `send` or `sell_and_send` from the raw parameters the network shows. */
export function readSend(params: { value: string }[] = []) {
  const [contract, name, from, ...rest] = params.map((p) => readValue(p.value));
  // The sales come first in the longer one. What they really cost is in the balance changes.
  if (name === "sell_and_send") rest.shift();
  else if (name !== "send") return null;
  if (rest.length !== 5 || !OUR_CONTRACTS.includes(String(contract))) return null;
  const [amount, fee, domain, recipient, owner] = rest;
  const network = byDomain(Number(domain));
  if (!network) return null;
  if (typeof amount !== "bigint" || typeof fee !== "bigint") return null;
  const bytes = (owner ?? recipient) as Uint8Array;
  return {
    from: String(from),
    network,
    total: amount,
    usd: fromUnits(amount - fee),
    remote: Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join(""),
  };
}

const codeOf = (m: Market, code?: string, issuer?: string): Code | undefined =>
  CODES.find((c) => c === code && m.issuers[c] === issuer);
const isUsdc = (r: Row) => r.asset_code === USDC.code && r.asset_issuer === USDC.issuer;
const isXlm = (r: Row) => r.asset_type === "native";

function readOne(me: string, m: Market, hash: string, ops: Row[]): Entry | null {
  const at = ops[0].created_at;
  const base = { hash, at, network: "Stellar" as const };
  const moves = ops.filter((r) => r.type === "payment" || r.type.startsWith("path_payment"));
  const out = moves.filter((r) => r.from === me && (isUsdc(r) || isXlm(r)));
  const opened = ops.find((r) => r.type === "create_account" && r.funder === me);
  const sales = out.filter((r) => r.type === "path_payment_strict_receive");
  const sold = out.flatMap((r): Sold[] => {
    if (r.type === "payment") return isUsdc(r) ? [{ code: "USDC", amount: r.amount! }] : [];
    const code = codeOf(m, r.source_asset_code, r.source_asset_issuer);
    return code ? [{ code, amount: r.source_amount! }] : [];
  });

  const call = ops.find((r) => r.type === "invoke_host_function");
  const send = call && readSend(call.parameters);
  if (send && send.from === me) {
    // Empty for a plain `send`: its bonds were sold in the transaction before it.
    const changes = call.asset_balance_changes ?? [];
    /** What left the wallet, less what came back. The contract returns what the pool did not need. */
    const left = (is: (c: (typeof changes)[number]) => boolean) =>
      changes
        .filter(is)
        .reduce((t, c) => t + (c.from === me ? toUnits(c.amount) : c.to === me ? -toUnits(c.amount) : 0n), 0n);
    const together = CODES.map((code): Sold & { units: bigint } => {
      const units = left((c) => codeOf(m, c.asset_code, c.asset_issuer) === code);
      return { code, units, amount: fromUnits(units) };
    }).flatMap(({ units, ...x }): Sold[] => (units > 0n ? [x] : []));
    const cash = left((c) => c.asset_code === USDC.code && c.asset_issuer === USDC.issuer);
    if (together.length && cash > 0n) together.push({ code: "USDC", amount: fromUnits(cash) });
    return { ...base, kind: "pay", network: send.network, usd: send.usd, remote: send.remote, sold: together };
  }

  const held = ops.find((r) => r.type === "create_claimable_balance" && r.asset === keyOf(USDC));
  if (held && (held.source_account ?? me) === me) {
    const to = held.claimants?.map((c) => c.destination).find((d) => d !== me);
    // Dollars that were already in the wallet leave no line of their own.
    const fromBonds = sum(sales.map((r) => r.amount!));
    const cash = toUnits(held.amount!) - toUnits(fromBonds);
    const all = cash > 0n ? [...sold, { code: "USDC" as const, amount: fromUnits(cash) }] : sold;
    return { ...base, kind: "pay", to, usd: held.amount, heldBy: held.id, sold: all };
  }
  // The amount and sender are filled in by getHistory, because the ledger's line does not carry them.
  const claim = ops.find((r) => r.type === "claim_claimable_balance" && r.claimant === me && r.asset === keyOf(USDC));
  if (claim)
    return { ...base, kind: claim.from === me ? "back" : "receive", from: claim.from, usd: claim.amount, sold: [] };

  if (opened && sales.length)
    return { ...base, kind: "pay", to: opened.account, opened: true, xlm: opened.starting_balance, sold };
  if (out.length && sold.length) {
    const to = out[0].to!;
    const amount = sum(out.map((r) => r.amount!));
    const paid = out[0].to_muxed ?? to;
    if (isXlm(out[0])) return to === me ? null : { ...base, kind: "pay", to: paid, xlm: amount, sold };
    return { ...base, kind: to === me ? "unsent" : "pay", to: paid, usd: amount, sold };
  }

  const incoming = moves.filter((r) => r.to === me && r.from !== me);
  const bonds = incoming.flatMap((r): Sold[] => {
    const code = codeOf(m, r.asset_code, r.asset_issuer);
    return code ? [{ code, amount: r.amount! }] : [];
  });
  if (bonds.length) {
    bonds.sort((a, b) => CODES.indexOf(a.code as Code) - CODES.indexOf(b.code as Code));
    return { ...base, kind: incoming[0].from === m.maker ? "add" : "receive", from: incoming[0].from, sold: bonds };
  }
  const usd = incoming.filter(isUsdc);
  if (usd.length) return { ...base, kind: "receive", from: usd[0].from, usd: sum(usd.map((r) => r.amount!)), sold: [] };
  const xlm = incoming.filter((r) => isXlm(r) && r.from !== FRIENDBOT);
  if (xlm.length) return { ...base, kind: "receive", from: xlm[0].from, xlm: sum(xlm.map((r) => r.amount!)), sold: [] };
  // Someone's payment opened this account. The market and the faucet also open accounts, but those are not payments.
  const birth = ops.find((r) => r.type === "create_account" && r.account === me);
  if (birth && birth.funder !== m.maker && birth.funder !== FRIENDBOT)
    return { ...base, kind: "receive", from: birth.funder, xlm: birth.starting_balance, sold: [] };
  return null;
}

/** Groups raw operations (newest first) into payments. */
export function readHistory(me: string, m: Market, rows: Row[]): Entry[] {
  const groups = new Map<string, Row[]>();
  for (const r of rows) groups.set(r.transaction_hash, [...(groups.get(r.transaction_hash) ?? []), r]);
  const out = [...groups].flatMap(([hash, ops]) => readOne(me, m, hash, ops) ?? []);
  // A payment to another network can be two transactions: the sale, then the send that follows it.
  for (let i = 0; i < out.length; i++) {
    if (out[i].network === "Stellar" || out[i].sold.length) continue;
    const j = out.findIndex((e, k) => k > i && e.kind === "unsent");
    if (j < 0) continue;
    out[i] = { ...out[i], saleHash: out[j].hash, sold: out[j].sold };
    out.splice(j, 1);
  }
  return out;
}

const known = new Map<string, ReturnType<typeof heldStory>>();
/** Asked once per page load: a collected balance never changes again. */
const story = (id: string) => {
  if (!known.has(id)) {
    const asked = heldStory(id);
    known.set(id, asked);
    // A lost answer is not remembered, or Activity would stay broken until the page loads again.
    asked.catch(() => known.delete(id));
  }
  return known.get(id)!;
};

export async function getHistory(me: string, m: Market): Promise<Entry[]> {
  try {
    const rows = await list<Row>(`/accounts/${me}/operations?order=desc&limit=200`);
    const claims = rows.filter((r) => r.type === "claim_claimable_balance" && r.balance_id);
    await Promise.all(
      claims.map(async (r) => {
        const { amount, asset, from } = await story(r.balance_id!);
        Object.assign(r, { amount, asset, from });
      }),
    );
    return readHistory(me, m, rows);
  } catch (e) {
    if (isNotFound(e)) return [];
    throw e;
  }
}
