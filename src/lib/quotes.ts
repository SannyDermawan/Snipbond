import { assetOf, type Code, CODES, keyOf, type Market, routeOf, type Source, type Token, USDC } from "./assets";
import { type Balances, getBalances, list } from "./horizon";
import { type Rate, toUnits, worthCents } from "./money";

export type Quote = { rate: Rate; /** Test bonds the maker can still hand out. */ stock: bigint };
export type Quotes = { bonds: Partial<Record<Code, Quote>>; /** USDC the market can still pay out. */ usdc: bigint; /** XLM for one dollar, and how much is left. */ xlm?: { rate: Rate; left: bigint } };

type OfferRow = { selling: Row; buying: Row; amount: string; price_r: { n: number | string; d: number | string } };
type Row = { asset_type: string; asset_code?: string; asset_issuer?: string };
const is = (r: Row, a: Token) => r.asset_code === a.code && r.asset_issuer === a.issuer;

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
  const native = offers.find((o) => o.selling.asset_type === "native" && is(o.buying, route));
  return {
    bonds,
    usdc: usdcOffer ? toUnits(usdcOffer.amount) : 0n,
    // The offer states dollars for one XLM. Turned over, it is XLM for one dollar.
    xlm: native && {
      rate: { n: BigInt(native.price_r.d), d: BigInt(native.price_r.n) },
      left: toUnits(native.amount),
    },
  };
}
export async function getQuotes(m: Market): Promise<Quotes> {
  const [offers, maker] = await Promise.all([
    list<OfferRow>(`/offers?seller=${m.maker}&limit=50`),
    getBalances(m.maker),
  ]);
  return readQuotes(m, offers, maker);
}

const ONE_TO_ONE: Rate = { n: 1n, d: 1n };
export type Holding = { code: Source; units: bigint; rate: Rate | null; cents: number };
/** Every bond, then the dollars that are already in the wallet. */
export const holdingsOf = (m: Market, q: Quotes, b: Balances): Holding[] =>
  [...CODES, "USDC" as const].map((code) => {
    const units = toUnits(b.tokens[keyOf(code === "USDC" ? USDC : assetOf(m, code))] ?? "0");
    const rate = code === "USDC" ? ONE_TO_ONE : (q.bonds[code]?.rate ?? null);
    return { code, units, rate, cents: rate ? worthCents(units, rate) : 0 };
  });

/** One request may take at most this part of the stock that is left. */
const SHARE = 20n;
/** The free set of test bonds, in cents. Official USTRY and CETES test tokens are scarce, so those are small. */
const STARTER: Record<Market["mode"], Record<Code, number>> = {
  public: { USTRY: 30, CETES: 4, TESOURO: 2500, GILTS: 700, USDY: 4500 },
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
