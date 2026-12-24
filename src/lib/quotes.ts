import { type Asset, horizon, type Balances, getBalances, keyOf } from "./stellar";
import { assetOf, type Code, CODES, type Market, routeOf, USDC } from "./assets";
import { type Rate, toUnits, worthCents } from "./money";

export type Quote = { rate: Rate; /** Test bonds the maker can still hand out. */ stock: bigint };
export type Quotes = { bonds: Partial<Record<Code, Quote>>; /** USDC the market can still pay out. */ usdc: bigint };

type OfferRow = { selling: Row; buying: Row; amount: string; price_r: { n: number | string; d: number | string } };
type Row = { asset_type: string; asset_code?: string; asset_issuer?: string };
const is = (r: Row, a: Asset) => r.asset_code === a.getCode() && r.asset_issuer === a.getIssuer();

/** Turns the market maker's live offers into prices. A bond with no offer has no route and no quote. */
export function readQuotes(m: Market, offers: OfferRow[], maker: Balances): Quotes {
  const route = routeOf(m);
  const usdcOffer = offers.find((o) => is(o.selling, USDC) && is(o.buying, route));
  const bonds: Quotes["bonds"] = {};
  if (usdcOffer) {
    // The dollar leg is fixed at 1 to 1. Anything else would make every quote below wrong.
    if (BigInt(usdcOffer.price_r.n) !== BigInt(usdcOffer.price_r.d)) throw new Error("Unexpected ROUTE price");
    for (const code of CODES) {
      const bond = assetOf(m, code);
      const o = offers.find((x) => is(x.selling, route) && is(x.buying, bond));
      if (!o) continue;
      bonds[code] = {
        rate: { n: BigInt(o.price_r.n), d: BigInt(o.price_r.d) },
        stock: toUnits(maker.tokens[keyOf(bond)] ?? "0"),
      };
    }
  }
  return { bonds, usdc: usdcOffer ? toUnits(usdcOffer.amount) : 0n };
}
export async function getQuotes(m: Market): Promise<Quotes> {
  const [offers, maker] = await Promise.all([horizon.offers().seller(m.maker).limit(50).call(), getBalances(m.maker)]);
  return readQuotes(m, offers.records as unknown as OfferRow[], maker);
}

export type Holding = { code: Code; units: bigint; rate: Rate | null; cents: number };
export const holdingsOf = (m: Market, q: Quotes, b: Balances): Holding[] =>
  CODES.map((code) => {
    const units = toUnits(b.tokens[keyOf(assetOf(m, code))] ?? "0");
    const rate = q.bonds[code]?.rate ?? null;
    return { code, units, rate, cents: rate ? worthCents(units, rate) : 0 };
  });

/** One request may take at most this part of the stock that is left. */
const SHARE = 20n;
/** What a new account gets, in cents. Official USTRY and CETES test tokens are scarce, so those are small. */
const STARTER: Record<Market["mode"], Record<Code, number>> = {
  public: { USTRY: 30, CETES: 4, TESOURO: 3500, GILTS: 1000, USDY: 3000 },
  local: { USTRY: 3000, CETES: 2000, TESOURO: 2000, GILTS: 2000, USDY: 3000 },
};
/** Largest single request for each bond, in cents, given the stock left right now. */
export const maxAdd = (q: Quotes) =>
  Object.fromEntries(
    CODES.map((c) => {
      const b = q.bonds[c];
      return [c, b ? Math.min(100_000, worthCents(b.stock / SHARE, b.rate)) : 0];
    }),
  ) as Record<Code, number>;
/** The starter set, cut down to what the stock allows. */
export function starterSet(m: Market, q: Quotes): Partial<Record<Code, number>> {
  const max = maxAdd(q);
  return Object.fromEntries(CODES.map((c) => [c, Math.min(STARTER[m.mode][c], max[c])]).filter(([, v]) => v));
}
