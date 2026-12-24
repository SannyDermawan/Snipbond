import { Horizon, scValToNative, xdr } from "@stellar/stellar-sdk";
import { type Code, CODES, CONTRACT_ID, type Market, USDC } from "./assets";
import { byDomain, type Network } from "./networks";
import { fromUnits, toUnits } from "./money";
import { horizon } from "./stellar";

export type Sold = { code: Code; amount: string };
/** One line in Activity. Everything here is read from the ledger, not from our own records. */
export type Entry = {
  kind: "pay" | "add" | "receive" | "unsent";
  hash: string;
  /** For payments to another network: the first transaction, which sold the bonds. */
  saleHash?: string;
  at: string;
  /** Dollars, when the ledger states them. Added bonds are valued later, at today's price. */
  usd?: string;
  to?: string;
  from?: string;
  /** Recipient on another network, as 32 bytes in hex. */
  remote?: string;
  network: Network;
  sold: Sold[];
};

type Row = {
  type: string;
  transaction_hash: string;
  created_at: string;
  from?: string;
  to?: string;
  amount?: string;
  source_amount?: string;
  asset_code?: string;
  asset_issuer?: string;
  source_asset_code?: string;
  source_asset_issuer?: string;
  parameters?: { value: string; type: string }[];
};
const native = (v: string) => scValToNative(xdr.ScVal.fromXDR(v, "base64"));
const add = (a: string, b: string) => fromUnits(toUnits(a) + toUnits(b));

/** Reads a call to our contract's `send` from the raw parameters Horizon shows. */
export function readSend(params: { value: string }[] = []) {
  if (params.length !== 8 || native(params[0].value) !== CONTRACT_ID || native(params[1].value) !== "send") return null;
  const [from, amount, fee, domain, recipient, owner] = params.slice(2).map((p) => native(p.value));
  const network = byDomain(Number(domain));
  if (!network) return null;
  const bytes = (owner ?? recipient) as Uint8Array;
  const total = BigInt(amount);
  return {
    from: String(from),
    network,
    total: fromUnits(total),
    usd: fromUnits(total - BigInt(fee)),
    fee: fromUnits(BigInt(fee)),
    remote: Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join(""),
  };
}

const codeOf = (m: Market, code?: string, issuer?: string) => CODES.find((c) => c === code && m.issuers[c] === issuer);
const isUsdc = (r: Row) => r.asset_code === "USDC" && r.asset_issuer === USDC.getIssuer();

/** Groups raw operations (newest first) into payments. */
export function readHistory(me: string, m: Market, rows: Row[]): Entry[] {
  const out: Entry[] = [];
  const groups = new Map<string, Row[]>();
  for (const r of rows) groups.set(r.transaction_hash, [...(groups.get(r.transaction_hash) ?? []), r]);
  for (const [hash, ops] of groups) {
    const at = ops[0].created_at;
    const sales = ops.filter((r) => r.type === "path_payment_strict_receive" && isUsdc(r) && r.from === me);
    const call = ops.find((r) => r.type === "invoke_host_function");
    const send = call && readSend(call.parameters);
    const gifts = ops.filter((r) => r.type === "payment" && r.to === me && codeOf(m, r.asset_code, r.asset_issuer));
    const incoming = ops.filter((r) => r.type.startsWith("path_payment") && isUsdc(r) && r.to === me && r.from !== me);
    if (sales.length) {
      const to = sales[0].to!;
      out.push({
        kind: to === me ? "unsent" : "pay",
        hash,
        at,
        to,
        network: "Stellar",
        usd: sales.reduce((t, r) => add(t, r.amount!), "0"),
        sold: sales.flatMap((r) => {
          const code = codeOf(m, r.source_asset_code, r.source_asset_issuer);
          return code ? [{ code, amount: r.source_amount! }] : [];
        }),
      });
    } else if (send && send.from === me) {
      out.push({ kind: "pay", hash, at, network: send.network, usd: send.usd, remote: send.remote, sold: [] });
    } else if (gifts.length) {
      out.push({
        kind: "add",
        hash,
        at,
        from: gifts[0].from,
        network: "Stellar",
        sold: gifts
          .map((r) => ({ code: r.asset_code as Code, amount: r.amount! }))
          .sort((a, b) => CODES.indexOf(a.code) - CODES.indexOf(b.code)),
      });
    } else if (incoming.length) {
      out.push({
        kind: "receive",
        hash,
        at,
        from: incoming[0].from,
        network: "Stellar",
        usd: incoming.reduce((t, r) => add(t, r.amount!), "0"),
        sold: [],
      });
    }
  }
  // A payment to another network is two transactions: the sale, then the send that follows it.
  for (let i = 0; i < out.length; i++) {
    if (out[i].network === "Stellar") continue;
    const j = out.findIndex((e, k) => k > i && e.kind === "unsent");
    if (j < 0) continue;
    out[i] = { ...out[i], saleHash: out[j].hash, sold: out[j].sold };
    out.splice(j, 1);
  }
  return out;
}

export async function getHistory(me: string, m: Market): Promise<Entry[]> {
  const page = await horizon
    .operations()
    .forAccount(me)
    .order("desc")
    .limit(200)
    .call()
    .catch((e) => {
      if (e?.response?.status === 404) return null;
      throw e;
    });
  return page ? readHistory(me, m, page.records as unknown as Row[]) : [];
}
export type { Horizon };
