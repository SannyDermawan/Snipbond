import { type Code, CODES } from "./assets";
import snapshot from "../config/price-history.json";

/**
 * Real daily closing prices from the public Stellar exchange, for the chart only.
 * This is the one place that reads mainnet, and it can only read. GILTS has no dollar market there.
 */
const URL_ = "https://horizon.stellar.org/trade_aggregations";
const USDC_ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const ETHERFUSE = "GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC";
const ISSUER: Partial<Record<Code, string>> = {
  USTRY: ETHERFUSE,
  CETES: ETHERFUSE,
  TESOURO: ETHERFUSE,
  USDY: "GAJMPX5NBOG6TQFPQGRABJEEB2YE7RFRLUKJDZAZGAD5GFX4J7TADAZ6",
};
const DAY = 86_400_000;
/** Day number since 1970 -> closing price. */
export type Series = { day: number; usd: number }[];
export type Candles = Partial<Record<Code, Series>>;

async function fetchSeries(code: Code, issuer: string): Promise<Series> {
  const end = Date.now();
  const q = new URLSearchParams({
    base_asset_type: code.length > 4 ? "credit_alphanum12" : "credit_alphanum4",
    base_asset_code: code,
    base_asset_issuer: issuer,
    counter_asset_type: "credit_alphanum4",
    counter_asset_code: "USDC",
    counter_asset_issuer: USDC_ISSUER,
    resolution: String(DAY),
    start_time: String(end - 95 * DAY),
    end_time: String(end),
    order: "asc",
    limit: "120",
  });
  const r = await fetch(`${URL_}?${q}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Price history ${r.status}`);
  const body = (await r.json()) as { _embedded: { records: { timestamp: string; close: string }[] } };
  return body._embedded.records.map((x) => ({ day: Math.floor(Number(x.timestamp) / DAY), usd: Number(x.close) }));
}

/** Live prices, or the dated copy in this repo when the exchange cannot be reached. */
export async function getCandles(): Promise<{ candles: Candles; copiedOn?: string }> {
  try {
    const got = await Promise.all(
      CODES.filter((c) => ISSUER[c]).map(async (c) => [c, await fetchSeries(c, ISSUER[c]!)] as const),
    );
    if (got.some(([, s]) => s.length < 8)) throw new Error("Too little history");
    return { candles: Object.fromEntries(got) };
  } catch {
    return { candles: snapshot.candles as Candles, copiedOn: snapshot.date };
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
/** What today's bonds were worth on each of the last `days` days. Null if no bond has a history. */
export function valueLine(c: Candles, amounts: Partial<Record<Code, number>>, days: number): number[] | null {
  const held = CODES.filter((k) => c[k]?.length && (amounts[k] ?? 0) > 0);
  if (!held.length) return null;
  const last = Math.max(...held.map((k) => c[k]!.at(-1)!.day));
  return Array.from({ length: days }, (_, i) =>
    held.reduce((t, k) => t + amounts[k]! * priceOn(c[k]!, last - days + 1 + i)!, 0),
  );
}
export function change30(s?: Series): number | null {
  if (!s?.length) return null;
  const now = s.at(-1)!;
  const then = priceOn(s, now.day - 30);
  return then ? (now.usd / then - 1) * 100 : null;
}
