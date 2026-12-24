/**
 * All money maths. Whole numbers only: USD cents as `number`, token amounts as `bigint`
 * in Stellar's 7 decimal units. No floating point touches an amount that is signed.
 */
export const ONE = 10_000_000n;
const PER_CENT = 100_000n;

/** Bonds needed for one dollar, as a fraction. This is the inverse of the bond's dollar price. */
export type Rate = { n: bigint; d: bigint };

export const centsToUnits = (cents: number) => BigInt(cents) * PER_CENT;
const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

/** "1.5" -> 15000000n. Throws on anything that is not a plain decimal with up to 7 places. */
export function toUnits(s: string): bigint {
  const m = /^(\d+)(?:\.(\d{1,7}))?$/.exec(s);
  if (!m) throw new Error(`Not an amount: ${s}`);
  return BigInt(m[1]) * ONE + BigInt((m[2] ?? "").padEnd(7, "0"));
}
/** 15000000n -> "1.5000000", the form Stellar expects. */
export function fromUnits(u: bigint): string {
  if (u < 0n) throw new Error("Negative amount");
  return `${u / ONE}.${(u % ONE).toString().padStart(7, "0")}`;
}
export const unitsToNumber = (u: bigint) => Number(u) / 1e7;

/** "12", "12.5", "12.50" -> cents. Returns 0 for anything else. */
export function parseCents(s: string): number {
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(s);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : 0;
}

/** Stellar price of an offer that sells dollars for bonds: bonds per dollar, 1 / dollar price. */
export function rateFromUsd(usd: string): Rate {
  const units = toUnits(usd);
  if (units <= 0n) throw new Error("Price must be above zero");
  // Offers store a 32 bit fraction, so scale down to 6 decimals and reduce it.
  let n = 1_000_000n;
  let d = units / 10n;
  if (d === 0n) throw new Error("Price is too small");
  let [a, b] = [n, d];
  while (b) [a, b] = [b, a % b];
  n /= a;
  d /= a;
  return { n, d };
}
export const usdFromRate = (r: Rate) => Number(r.d) / Number(r.n);

/** Bonds to sell so that exactly `usdc` units come out. Rounds up, as the network does. */
export const bondsFor = (usdc: bigint, r: Rate) => ceilDiv(usdc * r.n, r.d);
/** What a bond balance can pay for, in whole cents, rounded down. */
export const worthCents = (bonds: bigint, r: Rate) => Number((bonds * r.d) / r.n / PER_CENT);

/** Most bonds the sale may take: the quote plus the price limit (0.5 means 0.5%). */
export function withLimit(bonds: bigint, percent: number): bigint {
  const bp = BigInt(Math.round(percent * 100));
  return ceilDiv(bonds * (10_000n + bp), 10_000n);
}

export type Slice<K extends string = string> = { code: K; cents: number };
/**
 * Equal dollars from each bond. A bond that runs short gives what it has and the others cover
 * the rest. Leftover cents go to the bonds with the highest value. Null means not enough.
 */
export function split<K extends string>(cents: number, holdings: { code: K; cap: number }[]): Slice<K>[] | null {
  if (!Number.isInteger(cents) || cents < 0) throw new Error("Whole cents only");
  const byValue = holdings.filter((h) => h.cap > 0).sort((a, b) => a.cap - b.cap);
  const share = new Map<K, number>();
  let left = cents;
  byValue.forEach((h, i) => {
    const give = Math.min(h.cap, Math.floor(left / (byValue.length - i)));
    share.set(h.code, give);
    left -= give;
  });
  if (left > 0) return null;
  return holdings.filter((h) => share.get(h.code)).map((h) => ({ code: h.code, cents: share.get(h.code)! }));
}

/** Circle counts USDC in 6 decimals and Stellar in 7. */
export const circleToUnits = (micro: number | bigint) => BigInt(micro) * 10n;
/** A Circle fee rounded up to whole cents, because the split works in cents. */
export const feeCents = (micro: number) => Math.ceil(micro / 10_000);
