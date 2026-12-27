import type { Code } from "./assets";
import { ISSUER, USDC_ISSUER } from "./candles";

/**
 * What a payment would cost on Stellar's real network right now. It asks the public exchange the same question a
 * payment asks, "how much of this bond gives exactly this many dollars", and stops there. Nothing is signed or sent.
 */
const HORIZON = "https://horizon.stellar.org";
/** The payments we try, in dollars. */
export const TRIED = [5, 20] as const;
/** Bonds that have to be sold, or null when nobody buys that much. */
export type Trial = {
  sells: Record<(typeof TRIED)[number], number | null>;
  /** Dollars lost on the $20 sale against the middle between the best buyer and the best seller. */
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
export const cheapest = (routes: Hop[]) => (routes.length ? Math.min(...routes.map((r) => Number(r.source_amount))) : null);
export function lostOn(dollars: number, sold: number | null, book: Book): number | null {
  const [bid, sell] = [book.bids[0], book.asks[0]];
  if (sold === null || !bid || !sell) return null;
  return Math.max(0, (sold * (Number(bid.price) + Number(sell.price))) / 2 - dollars);
}

export async function tryPayments(code: Code): Promise<Trial> {
  const issuer = ISSUER[code];
  const sold = (dollars: number) =>
    ask<{ _embedded: { records: Hop[] } }>("/paths/strict-receive", {
      source_assets: `${code}:${issuer}`,
      destination_asset_type: "credit_alphanum4",
      destination_asset_code: "USDC",
      destination_asset_issuer: USDC_ISSUER,
      destination_amount: String(dollars),
    }).then((r) => cheapest(r._embedded.records));
  const [five, twenty, book] = await Promise.all([
    sold(5),
    sold(20),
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
  return { sells: { 5: five, 20: twenty }, lost: lostOn(20, twenty, book) };
}
