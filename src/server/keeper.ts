import { Account, Address, Asset, Contract, type Keypair, nativeToScVal, Operation, rpc, scValToNative, TransactionBuilder, type xdr } from "@stellar/stellar-sdk";
import prices from "../config/prices.json";
import { assetOf, type Code, CODES, keyOf, type Market, POOLED, ROUTER_ID, USDC } from "../lib/assets";
import { list, PASSPHRASE, read } from "../lib/horizon";
import { STARTER } from "../lib/quotes";
import { buildTx, FEE, RPC_URL, submit, toAsset } from "../lib/tx";

/**
 * Looks after the test market every few hours. Soroswap's testnet pools are small and anyone can trade in them,
 * so their prices run away, and official test bonds run out. This brings a pool's price back and refills a bond
 * that is nearly gone. Test tokens only. It never touches a visitor's payment or money.
 *
 * It must never empty the market, whatever the pools do. So every trade is small, and there are amounts it
 * leaves alone. All numbers are dollars.
 */
export const RULES = {
  /** A pool may be this far below or above its middle before anything happens. */
  band: 0.05,
  /** The middle is a little above our own price. Below our price the app cannot sell there under one approval. */
  middle: 1.05,
  /** Most that is traded in one bond: in one run, and in 24 hours. */
  perRun: 500,
  perDay: 1000,
  /** After this many trades the same way in 24 hours it waits. Someone is pushing the price, and we do not chase it. */
  sameWay: 3,
  /** A price that leaves again this soon after it was put right is left alone for now, in hours. */
  settle: 5,
  /** Below what this many new accounts need, a bond is refilled, up to what `refillTo` accounts need. */
  minimum: 10,
  refillTo: 15,
  /** Selling stops at what this many new accounts need. */
  keep: 50,
  /** Test dollars that are never spent, on top of the ones on offer to people who pay. */
  dollars: 10_000,
  /** Refilling matters more than the price, but not at any price: this many times ours at most. */
  dearest: 3,
};
const SMALLEST = 5;

export type Trade = { code: Code; way: "buy" | "sell"; usd: number; at: number };
export type Seen = {
  code: Code;
  /** Our price, and how much of the bond we have. */
  price: number;
  stock: number;
  /** What is in the pool, if there is one. */
  pool?: { usdc: number; bonds: number };
  /** Test dollars that can be spent at all. */
  free: number;
  /** Our own trades in the last 24 hours, for every bond. */
  past: Trade[];
  now: number;
};
/** `bonds` and `usd` are what the trade should move. Without `way`, `why` says why nothing happens. */
export type Plan = { code: Code; way?: "buy" | "sell" | "refill"; usd: number; bonds: number; why: string };

const HOUR = 3_600_000;
/** Dollars a pool asks for `bonds`, and dollars it gives for them. Soroswap keeps 0.3%. */
export const costOf = (p: { usdc: number; bonds: number }, bonds: number) => (p.usdc * bonds) / (p.bonds - bonds) / 0.997;
export const bondsFor = (p: { usdc: number; bonds: number }, usd: number) => (p.bonds * usd * 0.997) / (p.usdc + usd * 0.997);
const givesFor = (p: { usdc: number; bonds: number }, bonds: number) => (p.usdc * bonds * 0.997) / (p.bonds + bonds * 0.997);

export function decide(s: Seen): Plan {
  const { code, price, pool, now } = s;
  const nothing = (why: string): Plan => ({ code, usd: 0, bonds: 0, why });
  const mine = s.past.filter((t) => t.code === code && now - t.at < 24 * HOUR);
  const spare = Math.max(0, s.free - RULES.dollars);
  const today = Math.max(0, RULES.perDay - mine.reduce((sum, t) => sum + t.usd, 0));
  const budget = Math.min(RULES.perRun, today, spare);
  const forPeople = (n: number) => (STARTER[code] / 100 / price) * n;

  if (s.stock < forPeople(RULES.minimum)) {
    const want = forPeople(RULES.refillTo) - s.stock;
    if (!pool) return { code, way: "refill", usd: budget, bonds: want, why: "stock is low" };
    if (budget < SMALLEST) return nothing("stock is low, but the limit for today is used up");
    const bonds = Math.min(want, pool.bonds / 2, bondsFor(pool, budget));
    const usd = costOf(pool, bonds);
    if (usd / bonds > price * RULES.dearest) return nothing("stock is low, but the pool asks far too much");
    return { code, way: "refill", usd, bonds, why: "stock is low" };
  }
  if (!pool) return nothing("enough in stock");

  const middle = price * RULES.middle;
  const off = pool.usdc / pool.bonds / middle - 1;
  if (Math.abs(off) <= RULES.band) return nothing("price is fine");
  const way = off < 0 ? "buy" : "sell";
  const same = mine.filter((t) => t.way === way);
  if (same.length >= RULES.sameWay) return nothing("someone keeps pushing the price, so we wait");
  // A trade below the limit was enough to put the price right.
  if (same.some((t) => t.usd < RULES.perRun * 0.95 && now - t.at < RULES.settle * HOUR)) return nothing("it moved again right after a fix, so we wait");

  const product = pool.usdc * pool.bonds;
  if (way === "buy") {
    const want = (Math.sqrt(product * middle) - pool.usdc) / 0.997;
    const usd = Math.min(want, budget);
    if (usd < SMALLEST) return nothing(today < SMALLEST ? "the limit for today is used up" : "too few test dollars to spare");
    return { code, way, usd, bonds: bondsFor(pool, usd), why: "price is too low" };
  }
  const want = (Math.sqrt(product / middle) - pool.bonds) / 0.997;
  // The most bonds that bring in no more than a run or a day may move.
  const most = Math.min(RULES.perRun, today);
  const capped = most >= pool.usdc ? want : (most * pool.bonds) / (pool.usdc - most) / 0.997;
  const bonds = Math.min(want, capped, s.stock - forPeople(RULES.keep));
  if (bonds <= 0) return nothing(today <= 0 ? "the limit for today is used up" : "price is high, but we keep our stock");
  const usd = givesFor(pool, bonds);
  if (usd < SMALLEST) return nothing("price is high, but we keep our stock");
  return { code, way, usd, bonds, why: "price is too high" };
}

type Side = { asset_type?: string; asset_code?: string; asset_issuer?: string };
type Row = {
  type: string;
  created_at: string;
  paging_token: string;
  source_account: string;
  from?: string;
  to?: string;
  amount?: string;
  source_amount?: string;
  source_asset_type?: string;
  asset_balance_changes?: (Side & { from?: string; to?: string; amount: string })[];
} & Side;
/** The public ledger shows every trade the market made, so it is the memory and there is no database. */
export function readTrade(m: Market, r: Row): Trade | null {
  const at = Date.parse(r.created_at);
  const codeOf = (a: Side) => CODES.find((c) => keyOf(assetOf(m, c)) === `${a.asset_code}:${a.asset_issuer}`);
  if (r.source_account !== m.maker) return null;
  if (r.type === "invoke_host_function") {
    const moves = r.asset_balance_changes ?? [];
    const dollars = moves.find((x) => keyOf(USDC) === `${x.asset_code}:${x.asset_issuer}`);
    const code = moves.map(codeOf).find(Boolean);
    if (!dollars || !code) return null;
    return { code, way: dollars.from === m.maker ? "buy" : "sell", usd: Number(dollars.amount), at };
  }
  const code = codeOf(r);
  if (r.type !== "path_payment_strict_receive" || r.from !== m.maker || r.to !== m.maker || !code) return null;
  const each = r.source_asset_type === "native" ? Number(prices.xlm.usd) : 1;
  return { code, way: "buy", usd: Number(r.source_amount) * each, at };
}
/** The keeper started here. What was traded by hand before does not count towards its limits. */
const SINCE = Date.parse("2026-12-28T09:20:00Z");
async function pastTrades(m: Market, now: number): Promise<Trade[]> {
  const out: Trade[] = [];
  let cursor = "";
  for (let i = 0; i < 30; i++) {
    const page = await list<Row>(`/accounts/${m.maker}/payments?order=desc&limit=200&cursor=${cursor}`);
    for (const r of page) {
      const at = Date.parse(r.created_at);
      if (now - at >= 24 * HOUR || at < SINCE) return out;
      const trade = readTrade(m, r);
      if (trade) out.push(trade);
    }
    if (page.length < 200) return out;
    cursor = page[199].paging_token;
  }
  // Without the whole day the limits mean nothing, so do nothing.
  throw new Error("Too many payments to read the last day");
}

const i128 = (n: number) => nativeToScVal(BigInt(Math.round(n * 1e7)), { type: "i128" });
const contractOf = (a: Asset) => new Address(a.contractId(PASSPHRASE)).toScVal();
async function ask<T>(contract: string, name: string, args: xdr.ScVal[] = []): Promise<T> {
  const tx = new TransactionBuilder(new Account(ANYONE, "0"), { fee: FEE, networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(contract).call(name, ...args))
    .setTimeout(30)
    .build();
  const r = await new rpc.Server(RPC_URL).simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(r)) throw new Error(`${name} did not answer`);
  return scValToNative(r.result!.retval) as T;
}
/** A question costs nothing and is not signed, so any address will do as the one who asks. */
const ANYONE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

async function poolOf(bond: Asset) {
  const [a, b] = [contractOf(bond), contractOf(toAsset(USDC))];
  const factory = await ask<string>(ROUTER_ID, "get_factory");
  const pair = await ask<string>(factory, "get_pair", [a, b]);
  const [first, [r0, r1]] = await Promise.all([ask<string>(pair, "token_0"), ask<[bigint, bigint]>(pair, "get_reserves")]);
  const [bonds, usdc] = first === bond.contractId(PASSPHRASE) ? [r0, r1] : [r1, r0];
  return { usdc: Number(usdc) / 1e7, bonds: Number(bonds) / 1e7 };
}

/** One swap in a Soroswap pool, from and to the market's own account. */
async function swap(maker: Keypair, p: Plan, bond: Asset): Promise<string> {
  const usdc = toAsset(USDC);
  const [give, get, amount, least] = p.way === "sell" ? [bond, usdc, p.bonds, p.usd] : [usdc, bond, p.usd, p.bonds];
  const call = new Contract(ROUTER_ID).call(
    "swap_exact_tokens_for_tokens",
    i128(amount),
    i128(least * 0.99),
    nativeToScVal([give, get].map((a) => new Address(a.contractId(PASSPHRASE)))),
    new Address(maker.publicKey()).toScVal(),
    nativeToScVal(BigInt(Math.floor(Date.now() / 1000) + 300), { type: "u64" }),
  );
  const tx = await new rpc.Server(RPC_URL).prepareTransaction(await buildTx(maker.publicKey(), [call]));
  tx.sign(maker);
  return submit(tx);
}

/** Bonds without a pool: whatever official ones someone offers on Stellar's test exchange for XLM or USDC. */
async function fromOffers(maker: Keypair, p: Plan, bond: Asset, price: number, dry: boolean) {
  const rows = await list<{ seller: string; amount: string; price: string; buying: Side }>(
    `/offers?selling_asset_type=${bond.getAssetType()}&selling_asset_code=${bond.getCode()}&selling_asset_issuer=${bond.getIssuer()}&limit=100`,
  );
  const best = rows
    .filter((o) => o.seller !== maker.publicKey())
    .map((o) => {
      const xlm = o.buying.asset_type === "native";
      const known = xlm || keyOf(USDC) === `${o.buying.asset_code}:${o.buying.asset_issuer}`;
      return { xlm, each: Number(o.price), usd: known ? Number(o.price) * (xlm ? Number(prices.xlm.usd) : 1) : Infinity, amount: Number(o.amount) };
    })
    .filter((o) => o.usd <= price * RULES.dearest && o.amount * o.usd >= 0.01)
    .sort((a, b) => a.usd - b.usd)[0];
  if (!best) return { ...p, way: undefined, usd: 0, bonds: 0, why: "stock is low, and nobody offers any on testnet" };
  const bonds = Math.min(p.bonds, best.amount, p.usd / best.usd);
  const plan: Plan = { ...p, bonds, usd: bonds * best.usd };
  if (bonds * best.usd < 0.01) return { ...plan, way: undefined, why: "stock is low, but the limit for today is used up" };
  if (dry) return plan;
  const op = Operation.pathPaymentStrictReceive({
    sendAsset: best.xlm ? Asset.native() : toAsset(USDC),
    sendMax: (bonds * best.each * 1.01).toFixed(7),
    destination: maker.publicKey(),
    destAsset: bond,
    destAmount: bonds.toFixed(7),
    path: [],
  });
  const tx = await buildTx(maker.publicKey(), [op]);
  tx.sign(maker);
  return { ...plan, hash: await submit(tx) };
}

/** Looks at every bond once and trades where the rules say so. `dry` only says what it would do. */
export async function keep(m: Market, maker: Keypair, dry: boolean) {
  const now = Date.now();
  const past = await pastTrades(m, now);
  const done: (Plan & { hash?: string; pool?: number; ours: number; stock: number })[] = [];
  for (const code of CODES) {
    const price = Number(prices.bonds[code].usd);
    const bond = toAsset(assetOf(m, code));
    const row = { ours: price, stock: 0 };
    try {
      type Line = { asset_code?: string; asset_issuer?: string; balance: string; selling_liabilities: string };
      const { balances } = await read<{ balances: Line[] }>(`/accounts/${m.maker}`);
      const free = (key: string) => {
        const b = balances.find((x) => `${x.asset_code}:${x.asset_issuer}` === key);
        return b ? Number(b.balance) - Number(b.selling_liabilities) : 0;
      };
      const pool = POOLED.includes(code) ? await poolOf(bond) : undefined;
      const stock = free(keyOf(assetOf(m, code)));
      const seen = { ...row, stock, ...(pool && { pool: pool.usdc / pool.bonds }) };
      const plan = decide({ code, price, stock, pool, free: free(keyOf(USDC)), past, now });
      if (!plan.way) done.push({ ...plan, ...seen });
      else if (!pool) done.push({ ...(await fromOffers(maker, plan, bond, price, dry)), ...seen });
      else done.push({ ...plan, ...seen, ...(!dry && { hash: await swap(maker, plan, bond) }) });
    } catch (e) {
      console.error("keeper", code, e instanceof Error ? e.message : "unknown error");
      done.push({ code, usd: 0, bonds: 0, why: "could not look, so nothing was done", ...row });
    }
  }
  return { dry, bonds: done };
}
