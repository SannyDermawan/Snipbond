import { type Code, CODES } from "./assets";

/**
 * Real daily closing prices from the public Stellar exchange, for the chart only.
 * This file and realmarket.ts are the only places that read mainnet, and they can only read. GILTS has no dollar
 * market there.
 */
const URL_ = "https://horizon.stellar.org/trade_aggregations";
export const USDC_ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const ETHERFUSE = "GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC";
/** The real issuers, as they state them on their own sites. */
export const ISSUER: Record<Code, string> = {
  USTRY: ETHERFUSE,
  CETES: ETHERFUSE,
  TESOURO: ETHERFUSE,
  GILTS: ETHERFUSE,
  USDY: "GAJMPX5NBOG6TQFPQGRABJEEB2YE7RFRLUKJDZAZGAD5GFX4J7TADAZ6",
};
const DAY = 86_400_000;
/** Day number since 1970 -> closing price. */
export type Series = { day: number; usd: number }[];
export type Candles = Partial<Record<Code, Series>>;

async function fetchSeries(code: Code, issuer: string, from: number): Promise<Series> {
  const end = Date.now();
  const q = new URLSearchParams({
    base_asset_type: code.length > 4 ? "credit_alphanum12" : "credit_alphanum4",
    base_asset_code: code,
    base_asset_issuer: issuer,
    counter_asset_type: "credit_alphanum4",
    counter_asset_code: "USDC",
    counter_asset_issuer: USDC_ISSUER,
    resolution: String(DAY),
    start_time: String(from * DAY),
    end_time: String(end),
    order: "asc",
    limit: "200",
  });
  const r = await fetch(`${URL_}?${q}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Price history ${r.status}`);
  const body = (await r.json()) as { _embedded: { records: { timestamp: string; close: string }[] } };
  return body._embedded.records.map((x) => ({ day: Math.floor(Number(x.timestamp) / DAY), usd: Number(x.close) }));
}

/** Drops a single trade that is far off the prices around it, so it does not read as a crash. */
export function steady(s: Series): Series {
  return s.filter((x, i) => {
    const near = s
      .slice(Math.max(0, i - 3), i + 4)
      .map((p) => p.usd)
      .sort((a, b) => a - b);
    return Math.abs(x.usd / near[near.length >> 1] - 1) < 0.1;
  });
}

/**
 * A year of prices. Old days never change, so they come from the copy in this repo and only the
 * days since then are asked for. `copiedOn` is set when the exchange could not be reached.
 */
export async function getCandles(): Promise<{ candles: Candles; copiedOn?: string }> {
  const { default: copy } = await import("../config/price-history.json");
  const old = Object.entries(copy.prices).map(
    ([c, { first, usd }]) =>
      [c as Code, usd.flatMap((v, i) => (v === null ? [] : [{ day: first + i, usd: v }]))] as const,
  );
  const finish = (rows: (readonly [Code, Series])[]) => Object.fromEntries(rows.map(([c, s]) => [c, steady(s)])) as Candles;
  try {
    const live = await Promise.all(
      old.map(async ([c, s]) => {
        // The last copied day may not have been over yet.
        const from = Math.max(s.at(-1)!.day - 1, Math.floor(Date.now() / DAY) - 199);
        return [c, [...s.filter((p) => p.day < from), ...(await fetchSeries(c, ISSUER[c], from))] as Series] as const;
      }),
    );
    return { candles: finish(live) };
  } catch {
    return { candles: finish(old), copiedOn: copy.date };
  }
}

/** Price on a day, or the last one before it. */
export function priceOn(s: Series, day: number): number | null {
  let found: number | null = null;
  for (const p of s) {
    if (p.day > day) break;
    found = p.usd;
  }
  return found ?? s[0]?.usd ?? null;
}
export type Moves = { points: { day: number; value: number }[]; percent: number; dollars: number };
/**
 * How the bonds held today did over the last `days` days. One bond shows its price for one token.
 * Several show what today's amounts were worth. Null if none of them has a price history.
 */
export function movesOf(c: Candles, held: { code: Code; cents: number }[], days: number): Moves | null {
  const known = held.filter((h) => c[h.code]?.length && h.cents > 0);
  if (!known.length) return null;
  const last = Math.max(...known.map((h) => c[h.code]!.at(-1)!.day));
  const single = known.length === 1 && held.length === 1;
  const now = known.reduce((t, h) => t + h.cents, 0) / 100;
  const points = Array.from({ length: days + 1 }, (_, i) => {
    const day = last - days + i;
    const value = known.reduce((t, h) => {
      const s = c[h.code]!;
      return t + (single ? priceOn(s, day)! : ((h.cents / 100) * priceOn(s, day)!) / priceOn(s, last)!);
    }, 0);
    return { day, value };
  });
  const before = points[0].value / points.at(-1)!.value;
  return { points, percent: (1 / before - 1) * 100, dollars: now * (1 - before) };
}
