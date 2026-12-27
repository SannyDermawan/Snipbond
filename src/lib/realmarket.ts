import prices from "../config/prices.json";
import type { Code } from "./assets";
import { ISSUER, USDC_ISSUER } from "./candles";

/**
 * What a payment would cost on Stellar's real network right now. It asks the public exchange the same question a
 * payment asks, "how much of this bond gives exactly this many dollars", and stops there. Nothing is signed or sent.
 */
const HORIZON = "https://horizon.stellar.org";
/**
 * Bonds whose real token exists on mainnet, but that nobody really trades there yet. The odd offer that does appear
 * asks for hundreds of bonds for two dollars, so there is no price to show.
 */
export const NO_MARKET: Code[] = ["GILTS"];
/** The payments the status page tries, in dollars. */
export const TRIED = [5, 20] as const;
/** One sale of one bond. */
export type Trial = {
  /** Bonds that have to be sold, or null when nobody buys that much. */
  sells: number | null;
  /** What those bonds are really worth, in dollars. */
  worth: number;
  /** The part of that worth a sale would lose, 0.01 for 1%. Null when nobody buys that much. */
  lost: number | null;
};
type Hop = { source_amount: string };
type Book = { bids: { price: string }[]; asks: { price: string }[] };

async function ask<T>(path: string, q: Record<string, string>): Promise<T> {
  const r = await fetch(`${HORIZON}${path}?${new URLSearchParams(q)}`, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`Real market ${r.status}`);
  return r.json();
}
const type = (code: string) => (code.length > 4 ? "credit_alphanum12" : "credit_alphanum4");

/** The best of the routes the network offers, as a payment would take it. */
export const cheapest = (routes: Hop[]) =>
  routes.length ? Math.min(...routes.map((r) => Number(r.source_amount))) : null;
/** The highest price limit someone can set. A sale that loses more than this would always be cancelled. */
export const TOO_MUCH = 0.05;
/**
 * What one bond is worth: the middle between the best buyer and the best seller. When one side is missing, or the two
 * are far apart, the few offers there say nothing, so it is the last price we know from outside.
 */
export function fairPrice(book: Book, known: number): number {
  const [bid, sell] = [Number(book.bids[0]?.price), Number(book.asks[0]?.price)];
  return bid > 0 && sell - bid < sell * TOO_MUCH ? (bid + sell) / 2 : known;
}
export function trialOf(dollars: number, sells: number | null, fair: number): Trial {
  if (sells === null) return { sells, worth: 0, lost: null };
  const worth = sells * fair;
  return { sells, worth, lost: Math.max(0, 1 - dollars / worth) };
}

export async function trySale(code: Code, dollars: number): Promise<Trial> {
  const issuer = ISSUER[code];
  const [routes, book] = await Promise.all([
    ask<{ _embedded: { records: Hop[] } }>("/paths/strict-receive", {
      source_assets: `${code}:${issuer}`,
      destination_asset_type: "credit_alphanum4",
      destination_asset_code: "USDC",
      destination_asset_issuer: USDC_ISSUER,
      destination_amount: dollars.toFixed(2),
    }),
    ask<Book>("/order_book", {
      selling_asset_type: type(code),
      selling_asset_code: code,
      selling_asset_issuer: issuer,
      buying_asset_type: "credit_alphanum4",
      buying_asset_code: "USDC",
      buying_asset_issuer: USDC_ISSUER,
      limit: "1",
    }),
  ]);
  return trialOf(dollars, cheapest(routes._embedded.records), fairPrice(book, Number(prices.bonds[code].usd)));
}
