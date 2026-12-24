import { createHash, createHmac } from "node:crypto";
import { Asset, Keypair, Memo, Operation, type xdr } from "@stellar/stellar-sdk";
import { assetOf, type Code, CODES, type Market, routeOf, USDC } from "../lib/assets";
import { bondsFor, centsToUnits, fromUnits, rateFromUsd, worthCents } from "../lib/money";
import { getQuotes, type Quotes } from "../lib/quotes";
import { activate, buildTx, failureOf, getBalances, horizon, keyOf, submit } from "../lib/stellar";

/** Transactions start from these small accounts, so many visitors can be served at once. */
const CHANNELS = 8;
/** 1 XLM base, 6 trustlines at 0.5 XLM each, and the rest for contract fees. */
const START_XLM = "40";
/** What a new test account gets, in cents. Scarce official tokens get less. */
export const GRANT: Record<Market["mode"], Record<Code, number>> = {
  public: { USTRY: 30, CETES: 4, TESOURO: 4000, GILTS: 2500, USDY: 3000 },
  local: { USTRY: 3000, CETES: 2000, TESOURO: 2000, GILTS: 2000, USDY: 3000 },
};
/** One request may take at most this part of the stock that is left. */
const SHARE = 20n;
export const LIMIT = { accountsPerVisitor: 10, addsPerVisitor: 30, perDay: 600 };

export class MarketError extends Error {
  constructor(
    public code: "stock" | "limit" | "exists" | "trust" | "busy" | "input",
    message: string,
  ) {
    super(message);
  }
}

export const channel = (maker: Keypair, i: number) =>
  Keypair.fromRawEd25519Seed(createHash("sha256").update(maker.rawSecretKey()).update(`channel ${i}`).digest());
export const channels = (maker: Keypair) => Array.from({ length: CHANNELS }, (_, i) => channel(maker, i));

/** Largest single request for each bond, in cents, given the stock left right now. */
export function maxAdd(q: Quotes): Record<Code, number> {
  return Object.fromEntries(
    CODES.map((c) => {
      const b = q.bonds[c];
      return [c, b ? Math.min(100_000, worthCents(b.stock / SHARE, b.rate)) : 0];
    }),
  ) as Record<Code, number>;
}

/** A visitor as a one-way code that changes every day. It goes in the memo; the address never leaves the server. */
export const visitorTag = (maker: Keypair, visitor: string, day = new Date().toISOString().slice(0, 10)) =>
  createHmac("sha256", maker.rawSecretKey()).update(`${day}|${visitor}`).digest();

/**
 * Counts today's grants from the public ledger, so limits hold across every server instance
 * without a database. Only grants carry a hash memo.
 */
async function usedToday(maker: Keypair, tag: Buffer) {
  const today = new Date().toISOString().slice(0, 10);
  let page = await horizon.transactions().forAccount(maker.publicKey()).order("desc").limit(200).call();
  let all = 0;
  let mine = 0;
  for (let i = 0; i < 5; i++) {
    for (const t of page.records) {
      if (!t.created_at.startsWith(today)) return { all, mine };
      if (t.memo_type !== "hash" || !t.memo) continue;
      all++;
      if (Buffer.from(t.memo, "base64").equals(tag)) mine++;
    }
    if (page.records.length < 200) break;
    page = await page.next();
  }
  return { all, mine };
}
async function checkLimit(maker: Keypair, visitor: string, max: number) {
  const tag = visitorTag(maker, visitor);
  const { all, mine } = await usedToday(maker, tag);
  if (all >= LIMIT.perDay) throw new MarketError("limit", "The test market has reached its limit for today.");
  if (mine >= max) throw new MarketError("limit", "You have used all your free test bonds for today.");
  return Memo.hash(tag.toString("hex"));
}

async function fromChannel(maker: Keypair, ops: xdr.Operation[], memo: Memo) {
  const c = channel(maker, Math.floor(Math.random() * CHANNELS));
  const tx = await buildTx(c.publicKey(), ops, 120, memo);
  tx.sign(c, maker);
  return tx;
}

/**
 * Prepares one transaction that opens a test account, adds its trustlines and fills it with
 * bonds. The browser adds the new account's own signature, so its key never reaches a server.
 */
export async function openAccount(
  m: Market,
  maker: Keypair,
  address: string,
  visitor: string,
  max = LIMIT.accountsPerVisitor,
) {
  const [q, b, memo] = await Promise.all([getQuotes(m), getBalances(address), checkLimit(maker, visitor, max)]);
  if (b.exists) throw new MarketError("exists", "This account is already open.");
  const ceiling = maxAdd(q);
  const gifts = CODES.flatMap((code) => {
    const quote = q.bonds[code];
    const cents = Math.min(GRANT[m.mode][code], ceiling[code]);
    return quote && cents > 0 ? [{ code, amount: bondsFor(centsToUnits(cents), quote.rate) }] : [];
  });
  if (!gifts.length) throw new MarketError("stock", "The test market is out of bonds.");
  const source = maker.publicKey();
  const ops = [
    Operation.createAccount({ source, destination: address, startingBalance: START_XLM }),
    ...[...CODES.map((c) => assetOf(m, c)), USDC].map((asset) => Operation.changeTrust({ source: address, asset })),
    ...gifts.map((g) =>
      Operation.payment({ source, destination: address, asset: assetOf(m, g.code), amount: fromUnits(g.amount) }),
    ),
  ];
  return (await fromChannel(maker, ops, memo)).toXDR();
}

/** Sends free test bonds to an account that can already receive them. */
export async function addBonds(
  m: Market,
  maker: Keypair,
  address: string,
  code: Code,
  cents: number,
  visitor: string,
  max = LIMIT.addsPerVisitor,
) {
  const [q, b, memo] = await Promise.all([getQuotes(m), getBalances(address), checkLimit(maker, visitor, max)]);
  const asset = assetOf(m, code);
  const quote = q.bonds[code];
  if (!quote) throw new MarketError("stock", `${code} is out of stock.`);
  if (!Number.isInteger(cents) || cents < 1) throw new MarketError("input", "Enter an amount.");
  if (cents > maxAdd(q)[code]) throw new MarketError("stock", `The test market does not have that much ${code} left.`);
  if (!(keyOf(asset) in b.tokens)) throw new MarketError("trust", `This account cannot receive ${code} yet.`);
  const amount = fromUnits(bondsFor(centsToUnits(cents), quote.rate));
  const ops = [Operation.payment({ source: maker.publicKey(), destination: address, asset, amount })];
  for (let i = 0; ; i++) {
    try {
      return { hash: await submit(await fromChannel(maker, ops, memo)), amount };
    } catch (e) {
      // Two visitors landed on the same channel. Take another one.
      if (failureOf(e).tx === "tx_bad_seq" && i < 4) continue;
      throw e;
    }
  }
}

const MAX_OFFER = "100000000";
/** Offers that make "bond -> ROUTE -> USDC" work at the given dollar prices. */
export function offerOps(
  m: Market,
  usd: Record<Code, string>,
  usdcAmount: string,
  existing: Record<string, string> = {},
) {
  const route = routeOf(m);
  const sell = (selling: Asset, buying: Asset, amount: string, price: { n: number; d: number }) =>
    Operation.manageSellOffer({
      selling,
      buying,
      amount,
      price,
      offerId: existing[`${selling.getCode()}>${buying.getCode()}`] ?? "0",
    });
  return [
    ...CODES.map((c) => {
      const r = rateFromUsd(usd[c]);
      return sell(route, assetOf(m, c), MAX_OFFER, { n: Number(r.n), d: Number(r.d) });
    }),
    sell(USDC, route, usdcAmount, { n: 1, d: 1 }),
  ];
}
export async function existingOffers(maker: string) {
  const { records } = await horizon.offers().seller(maker).limit(50).call();
  return Object.fromEntries(records.map((o) => [`${o.selling.asset_code}>${o.buying.asset_code}`, String(o.id)]));
}

/** Test USDC bought with free test XLM on the testnet exchange. */
export async function buyOps(maker: string, want: Asset, xlm: string, slippage = 0.03) {
  const { records } = await horizon.strictSendPaths(Asset.native(), xlm, [want]).call();
  const best = records.sort((a, b) => Number(b.destination_amount) - Number(a.destination_amount))[0];
  if (!best) throw new MarketError("stock", `Nobody sells test ${want.getCode()} right now.`);
  return Operation.pathPaymentStrictSend({
    sendAsset: Asset.native(),
    sendAmount: xlm,
    destination: maker,
    destAsset: want,
    destMin: (Number(best.destination_amount) * (1 - slippage)).toFixed(7),
    path: best.path.map((p) =>
      p.asset_type === "native" ? Asset.native() : new Asset(p.asset_code!, p.asset_issuer!),
    ),
  });
}
export const channelOps = (maker: Keypair, xlm = "20") =>
  channels(maker).map((c) => Operation.createAccount({ destination: c.publicKey(), startingBalance: xlm }));

/**
 * Builds a complete practice market from nothing: fresh keys, free XLM, five practice tokens
 * and the offers that make them spendable. Only used on a developer's own machine.
 */
export async function buildPracticeMarket(usd: Record<Code, string>, say: (s: string) => void) {
  const maker = Keypair.random();
  const issuer = Keypair.random();
  say("Creating a practice market (1 of 3)…");
  await Promise.all([activate(maker.publicKey()), activate(issuer.publicKey())]);
  const market: Market = {
    mode: "local",
    maker: maker.publicKey(),
    routeIssuer: issuer.publicKey(),
    issuers: Object.fromEntries(CODES.map((c) => [c, issuer.publicKey()])) as Record<Code, string>,
  };
  const own = [routeOf(market), ...CODES.map((c) => assetOf(market, c))];
  say("Making practice bonds (2 of 3)…");
  const first = await buildTx(maker.publicKey(), [
    ...own.map((asset) => Operation.changeTrust({ asset })),
    Operation.changeTrust({ asset: USDC }),
    Operation.payment({
      source: issuer.publicKey(),
      destination: maker.publicKey(),
      asset: own[0],
      amount: "1000000000",
    }),
    ...own
      .slice(1)
      .map((asset) =>
        Operation.payment({ source: issuer.publicKey(), destination: maker.publicKey(), asset, amount: "10000000" }),
      ),
    ...channelOps(maker),
    await buyOps(maker.publicKey(), USDC, "4000", 0.1),
  ]);
  first.sign(maker, issuer);
  await submit(first);
  say("Opening the practice market (3 of 3)…");
  const usdc = (await getBalances(maker.publicKey())).tokens[keyOf(USDC)];
  const second = await buildTx(maker.publicKey(), offerOps(market, usd, usdc));
  second.sign(maker);
  await submit(second);
  return { market, secret: maker.secret() };
}
