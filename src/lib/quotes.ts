import { assetOf, type Code, CODES, keyOf, type Market, routeOf, type Source, type Token, USDC } from "./assets";
import { type Balances, getBalances, list } from "./horizon";
import { type Rate, toUnits, worthCents } from "./money";

export type Quote = { rate: Rate; /** Test bonds the maker can still hand out. */ stock: bigint };
export type Quotes = { bonds: Partial<Record<Code, Quote>>; /** USDC the market can still pay out. */ usdc: bigint; /** XLM for one dollar, and how much is left. */ xlm?: { rate: Rate; left: bigint } };

type OfferRow = { selling: Row; buying: Row; amount: string; price_r: { n: number | string; d: number | string } };
type Row = { asset_type?: string; asset_code?: string; asset_issuer?: string };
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

/** Most a single request can take of each bond, in cents. Official test tokens are scarce, UK ones most of all. */
const CAP: Record<Code, number> = { USTRY: 1000, CETES: 1000, TESOURO: 1000, GILTS: 200, USDY: 1000 };
/** The same, cut down to the stock that is left right now. */
export const maxAdd = (q: Quotes) =>
  Object.fromEntries(
    CODES.map((c) => {
      const b = q.bonds[c];
      return [c, b ? Math.min(CAP[c], worthCents(b.stock, b.rate)) : 0];
    }),
  ) as Record<Code, number>;
/**
 * What a new test account starts with, and a wallet that connects for the first time: $35.50
 * in all. US bonds are $5 because our stock is small, and UK bonds $0.50 until our stock of them is filled again.
 */
const STARTER: Record<Code, number> = { USTRY: 500, CETES: 1000, TESOURO: 1000, GILTS: 50, USDY: 1000 };
/** The starter set, cut down to the stock, and the bonds that came up short. */
export function starterSet(q: Quotes): { give: Partial<Record<Code, number>>; short: Code[] } {
  const max = maxAdd(q);
  return {
    give: Object.fromEntries(CODES.map((c) => [c, Math.min(STARTER[c], max[c])]).filter(([, v]) => v)),
    short: CODES.filter((c) => max[c] < STARTER[c]),
  };
}
/** Wallets that got bonds from us before this day had no starter set yet. */
const STARTER_SINCE = "2026-12-27T09:00:00Z";
/** Whether the market already gave this account bonds. The public ledger remembers, so nobody has to. */
export async function hadStarter(m: Market, address: string): Promise<boolean> {
  type Paid = { from?: string; asset_code?: string; asset_issuer?: string; created_at: string };
  const paid = await list<Paid>(`/accounts/${address}/payments?order=desc&limit=200`);
  return paid.some(
    (p) => p.from === m.maker && p.created_at >= STARTER_SINCE && CODES.some((c) => is(p, assetOf(m, c))),
  );
}
/** The free mix, in cents: the same amount of every bond, so the smallest limit sets it. A bond without that much left sits out. */
export function evenMix(q: Quotes): Partial<Record<Code, number>> {
  const each = Math.min(...Object.values(CAP));
  const max = maxAdd(q);
  return Object.fromEntries(CODES.filter((c) => max[c] >= each).map((c) => [c, each]));
}
