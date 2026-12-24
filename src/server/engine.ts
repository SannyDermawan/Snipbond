import { createHash } from "node:crypto";
import { Asset, Keypair, Memo, Operation, type xdr } from "@stellar/stellar-sdk";
import { assetOf, type Code, CODES, type Market, routeOf, USDC } from "../lib/assets";
import { bondsFor, centsToUnits, fromUnits, rateFromUsd } from "../lib/money";
import { getQuotes, maxAdd, type Quotes, starterSet } from "../lib/quotes";
import { activate, buildTx, failureOf, getBalances, horizon, keyOf, submit } from "../lib/stellar";

/** Transactions start from these small accounts, so many visitors can be served at once. */
const CHANNELS = 8;
/** 1 XLM base, 6 trustlines at 0.5 XLM each, and the rest for contract fees. */
const START_XLM = "40";
export class MarketError extends Error {
  constructor(
    public code: "stock" | "limit" | "exists" | "trust" | "input",
    message: string,
  ) {
    super(message);
  }
}

export const channel = (maker: Keypair, i: number) =>
  Keypair.fromRawEd25519Seed(createHash("sha256").update(maker.rawSecretKey()).update(`channel ${i}`).digest());
export const channels = (maker: Keypair) => Array.from({ length: CHANNELS }, (_, i) => channel(maker, i));

async function fromChannel(maker: Keypair, ops: xdr.Operation[], memo: Memo) {
  const c = channel(maker, Math.floor(Math.random() * CHANNELS));
  const tx = await buildTx(c.publicKey(), ops, 120, memo);
  tx.sign(c, maker);
  return tx;
}

/** Bonds to hand out for each requested dollar value, checked against what is left. */
function gifts(m: Market, q: Quotes, want: Partial<Record<Code, number>>) {
  const max = maxAdd(q);
  return CODES.filter((c) => want[c]).map((code) => {
    const cents = want[code]!;
    const quote = q.bonds[code];
    if (!Number.isInteger(cents) || cents < 1) throw new MarketError("input", "Enter an amount.");
    if (!quote || cents > max[code])
      throw new MarketError("stock", `The test market does not have that much ${code} left.`);
    return { asset: assetOf(m, code), amount: fromUnits(bondsFor(centsToUnits(cents), quote.rate)) };
  });
}

/**
 * Prepares one transaction that opens a test account, adds its trustlines and fills it with
 * bonds. The browser adds the new account's own signature, so its key never reaches a server.
 */
export async function openAccount(m: Market, maker: Keypair, address: string, memo: Memo) {
  const [q, b] = await Promise.all([getQuotes(m), getBalances(address)]);
  if (b.exists) throw new MarketError("exists", "This account is already open.");
  const list = gifts(m, q, starterSet(m, q));
  if (!list.length) throw new MarketError("stock", "The test market is out of bonds.");
  const source = maker.publicKey();
  const ops = [
    Operation.createAccount({ source, destination: address, startingBalance: START_XLM }),
    ...[...CODES.map((c) => assetOf(m, c)), USDC].map((asset) => Operation.changeTrust({ source: address, asset })),
    ...list.map((g) => Operation.payment({ source, destination: address, ...g })),
  ];
  return (await fromChannel(maker, ops, memo)).toXDR();
}

/** Sends free test bonds to an account that can already receive them. `want` is in cents. */
export async function addBonds(
  m: Market,
  maker: Keypair,
  address: string,
  want: Code | "ALL",
  cents: number,
  memo: Memo,
) {
  const [q, b] = await Promise.all([getQuotes(m), getBalances(address)]);
  const list = gifts(m, q, want === "ALL" ? starterSet(m, q) : { [want]: cents });
  if (!list.length) throw new MarketError("stock", "The test market is out of bonds.");
  const blocked = list.find((g) => !(keyOf(g.asset) in b.tokens));
  if (blocked) throw new MarketError("trust", `This account cannot receive ${blocked.asset.getCode()} yet.`);
  const ops = list.map((g) => Operation.payment({ source: maker.publicKey(), destination: address, ...g }));
  for (let i = 0; ; i++) {
    try {
      return await submit(await fromChannel(maker, ops, memo));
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
