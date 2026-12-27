import { createHash } from "node:crypto";
import { Asset, Keypair, type Memo, Operation, type xdr } from "@stellar/stellar-sdk";
import { assetOf, type Code, CODES, keyOf, type Market, routeOf, USDC } from "../lib/assets";
import { getHeld } from "../lib/held";
import { activate, failureOf, getBalances, list } from "../lib/horizon";
import { bondsFor, centsToUnits, fromUnits, rateFromUsd } from "../lib/money";
import { addedToday, freeMix, getQuotes, hadStarter, maxAdd, type Quotes, starterSet } from "../lib/quotes";
import { buildTx, submit, toAsset } from "../lib/tx";

/** Transactions start from these small accounts, so many visitors can be served at once. */
const CHANNELS = 8;
/** 1 XLM base, 6 trustlines at 0.5 XLM each, and the rest for contract fees. */
const START_XLM = "40";
export class MarketError extends Error {
  constructor(
    public code: "stock" | "limit" | "exists" | "trust" | "input" | "had",
    message: string,
  ) {
    super(message);
  }
}

export const channel = (maker: Keypair, i: number) =>
  Keypair.fromRawEd25519Seed(createHash("sha256").update(maker.rawSecretKey()).update(`channel ${i}`).digest());
export const channels = (maker: Keypair) => Array.from({ length: CHANNELS }, (_, i) => channel(maker, i));

async function fromChannel(maker: Keypair, ops: xdr.Operation[], memo: Memo, seconds = 120) {
  const c = channel(maker, Math.floor(Math.random() * CHANNELS));
  const tx = await buildTx(c.publicKey(), ops, seconds, memo);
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
    return { token: assetOf(m, code), amount: fromUnits(bondsFor(centsToUnits(cents), quote.rate)) };
  });
}

/** One payment for each bond, from the market. */
const giving = (maker: Keypair, to: string, give: ReturnType<typeof gifts>) =>
  give.map((g) =>
    Operation.payment({ source: maker.publicKey(), destination: to, asset: toAsset(g.token), amount: g.amount }),
  );

/**
 * Prepares one transaction that opens an account, lets it hold bonds and dollars, and puts the starter set
 * in it. A bond that is out of stock is left out and named. The browser or the wallet adds the account's own
 * signature, so its key never reaches a server. We pay the fee, so the wallet needs no XLM first.
 * A wallet may be open already. Then only what it lacks is added, and only the first time.
 */
export async function openAccount(m: Market, maker: Keypair, address: string, memo: Memo, wallet = false) {
  const [q, b] = await Promise.all([getQuotes(m), getBalances(address)]);
  if (b.exists && !wallet) throw new MarketError("exists", "This account is already open.");
  if (b.exists && (await hadStarter(m, address)))
    throw new MarketError("had", "This wallet already got its free test bonds.");
  const { give, short } = starterSet(q);
  const missing = [...CODES.map((c) => assetOf(m, c)), USDC].filter((t) => !(keyOf(t) in b.tokens));
  const ops = [
    ...(b.exists
      ? []
      : [Operation.createAccount({ source: maker.publicKey(), destination: address, startingBalance: START_XLM })]),
    ...missing.map((t) => Operation.changeTrust({ source: address, asset: toAsset(t) })),
    ...giving(maker, address, gifts(m, q, give)),
  ];
  // A person needs longer to approve than a browser does.
  return { xdr: (await fromChannel(maker, ops, memo, wallet ? 300 : 120)).toXDR(), short };
}

/** Sends free test bonds to an account that can already receive them. `want` is in cents. */
export async function addBonds(
  m: Market,
  maker: Keypair,
  address: string,
  want: Code | "ALL" | "STARTER",
  cents: number,
  memo: Memo,
) {
  const [q, b] = await Promise.all([getQuotes(m), getBalances(address)]);
  const starter = want === "STARTER" ? starterSet(q) : null;
  if (starter && b.exists && (await hadStarter(m, address)))
    throw new MarketError("had", "This wallet already got its free test bonds.");
  if (!starter && (await addedToday(m, address)))
    throw new MarketError("limit", "This account already added free test bonds today. You can add more tomorrow.");
  const give = gifts(m, q, starter ? starter.give : want === "ALL" ? freeMix(q) : { [want]: cents });
  if (!give.length) throw new MarketError("stock", "The test market is out of bonds.");
  const blocked = give.find((g) => !(keyOf(g.token) in b.tokens));
  if (blocked) throw new MarketError("trust", `This account cannot receive ${blocked.token.code} yet.`);
  const ops = giving(maker, address, give);
  for (let i = 0; ; i++) {
    try {
      return { hash: await submit(await fromChannel(maker, ops, memo)), short: starter?.short ?? [] };
    } catch (e) {
      // Two visitors landed on the same channel. Take another one.
      if (failureOf(e).tx === "tx_bad_seq" && i < 4) continue;
      throw e;
    }
  }
}

/** A little XLM for the fees of someone's next payment, when their account is opened here. */
const CLAIM_XLM = "2";
/**
 * Prepares the one transaction that lets someone collect USDC kept in their name. It opens their account
 * if needed, lets it hold USDC, and collects. We pay the fee and the reserve, so they need no XLM.
 * Only these exact steps are signed, and only for a balance that really is waiting for this address.
 */
export async function prepareClaim(maker: Keypair, address: string, id: string, memo: Memo) {
  const held = await getHeld(id);
  if (!held || held.to !== address) throw new MarketError("input", "Nothing is waiting for this wallet here.");
  const b = await getBalances(address);
  const source = maker.publicKey();
  const setup = [
    ...(b.exists ? [] : [Operation.createAccount({ source, destination: address, startingBalance: CLAIM_XLM })]),
    ...(keyOf(USDC) in b.tokens ? [] : [Operation.changeTrust({ source: address, asset: toAsset(USDC) })]),
  ];
  const ops = [
    ...(setup.length
      ? [
          Operation.beginSponsoringFutureReserves({ source, sponsoredId: address }),
          ...setup,
          Operation.endSponsoringFutureReserves({ source: address }),
        ]
      : []),
    Operation.claimClaimableBalance({ source: address, balanceId: id }),
  ];
  return (await fromChannel(maker, ops, memo)).toXDR();
}

const MAX_OFFER = "100000000";
/** Offers that make "bond -> ROUTE -> USDC" and "bond -> ROUTE -> XLM" work at the given dollar prices. */
export function offerOps(
  m: Market,
  usd: Record<Code, string>,
  xlmUsd: string,
  amounts: { usdc: string; xlm: string },
  existing: Record<string, string> = {},
) {
  const route = toAsset(routeOf(m));
  const name = (a: Asset) => (a.isNative() ? "XLM" : a.getCode());
  const sell = (selling: Asset, buying: Asset, amount: string, price: { n: number; d: number }) =>
    Operation.manageSellOffer({
      selling,
      buying,
      amount,
      price,
      offerId: existing[`${name(selling)}>${name(buying)}`] ?? "0",
    });
  // XLM is sold for ROUTE at its dollar price, which is a bond's rate turned over.
  const xlm = rateFromUsd(xlmUsd);
  return [
    ...CODES.map((c) => {
      const r = rateFromUsd(usd[c]);
      return sell(route, toAsset(assetOf(m, c)), MAX_OFFER, { n: Number(r.n), d: Number(r.d) });
    }),
    sell(toAsset(USDC), route, amounts.usdc, { n: 1, d: 1 }),
    sell(Asset.native(), route, amounts.xlm, { n: Number(xlm.d), d: Number(xlm.n) }),
  ];
}
type AssetRow = { asset_type: string; asset_code?: string; asset_issuer?: string };
export async function existingOffers(maker: string) {
  const rows = await list<{ id: string; selling: AssetRow; buying: AssetRow }>(`/offers?seller=${maker}&limit=50`);
  const name = (a: AssetRow) => a.asset_code ?? "XLM";
  return Object.fromEntries(rows.map((o) => [`${name(o.selling)}>${name(o.buying)}`, String(o.id)]));
}

/** Test tokens bought with free test XLM on the testnet exchange. */
export async function buyOps(maker: string, want: Asset, xlm: string, slippage = 0.03) {
  const rows = await list<{ destination_amount: string; path: AssetRow[] }>(
    `/paths/strict-send?source_asset_type=native&source_amount=${xlm}&destination_assets=${want.getCode()}:${want.getIssuer()}`,
  );
  const best = rows.sort((a, b) => Number(b.destination_amount) - Number(a.destination_amount))[0];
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

/** Kept for people who can only be paid in XLM. The rest opens test accounts. */
const PRACTICE_XLM = "2000";

/**
 * Builds a complete practice market from nothing: fresh keys, free XLM, five practice tokens
 * and the offers that make them spendable. Only used on a developer's own machine.
 */
export async function buildPracticeMarket(usd: Record<Code, string>, xlmUsd: string, say: (s: string) => void) {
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
  const own = [routeOf(market), ...CODES.map((c) => assetOf(market, c))].map(toAsset);
  say("Making practice bonds (2 of 3)…");
  const first = await buildTx(maker.publicKey(), [
    ...own.map((asset) => Operation.changeTrust({ asset })),
    Operation.changeTrust({ asset: toAsset(USDC) }),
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
    await buyOps(maker.publicKey(), toAsset(USDC), "4000", 0.1),
  ]);
  first.sign(maker, issuer);
  await submit(first);
  say("Opening the practice market (3 of 3)…");
  const usdc = (await getBalances(maker.publicKey())).tokens[keyOf(USDC)];
  const second = await buildTx(maker.publicKey(), offerOps(market, usd, xlmUsd, { usdc, xlm: PRACTICE_XLM }));
  second.sign(maker);
  await submit(second);
  return { market, secret: maker.secret() };
}
