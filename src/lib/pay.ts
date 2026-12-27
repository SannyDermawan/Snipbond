import { keyOf, type Source, USDC } from "./assets";
import { accountInside } from "./strkey";
import { failureOf, getBalances } from "./horizon";
import { bondsFor, centsToUnits, ONE, type Rate, split, toUnits, withLimit } from "./money";
import type { Holding } from "./quotes";
import { RATES } from "./rates";

/** What one bond contributes: dollars it pays, bonds sold at the quote, and the most it may sell. */
export type Part = { code: Source; cents: number; sell: bigint; max: bigint };

/** An empty choice means every bond. Dollars in the wallet are used when picked, or when there is nothing else. */
export function usable(holdings: Holding[], chosen: Source[]): Holding[] {
  if (chosen.length) return holdings.filter((h) => chosen.includes(h.code));
  const bonds = holdings.filter((h) => h.code !== "USDC");
  return bonds.some((h) => h.cents) ? bonds : holdings;
}
/** Works out what to sell for `cents`. Null means not enough. */
export function planSale(holdings: Holding[], cents: number, chosen: Source[], limit: number): Part[] | null {
  const from = usable(holdings, chosen).filter((h) => h.rate);
  const slices = split(
    cents,
    from.map((h) => ({ code: h.code, cap: h.cents })),
  );
  return slices && partsOf(from, slices, limit);
}
/** The savings that earn least pay first, so the best ones stay. Null means not enough. */
export function planBest(holdings: Holding[], cents: number, chosen: Source[], limit: number): Part[] | null {
  const from = usable(holdings, chosen).filter((h) => h.rate);
  let left = cents;
  const slices = [...from]
    .sort((a, b) => RATES[a.code] - RATES[b.code])
    .map((h) => {
      const give = Math.min(h.cents, left);
      left -= give;
      return { code: h.code, cents: give };
    });
  return left ? null : partsOf(from, slices, limit);
}
/** The same for amounts someone chose themselves. */
export function partsOf(holdings: Holding[], slices: { code: Source; cents: number }[], limit: number): Part[] {
  return slices
    .filter((s) => s.cents > 0)
    .map(({ code, cents }) => {
      const sell = bondsFor(centsToUnits(cents), holdings.find((h) => h.code === code)!.rate!);
      return { code, cents, sell, max: code === "USDC" ? sell : withLimit(sell, limit) };
    });
}
/**
 * Moves someone's own amounts so they add up to `cents` again, changing as little as possible.
 * Null when the picked bonds do not hold enough.
 */
export function settle(cents: number, own: { code: Source; cents: number; cap: number }[]): Map<Source, number> | null {
  const out = new Map(own.map((o) => [o.code, Math.min(o.cents, o.cap)]));
  let left = cents - [...out.values()].reduce((a, b) => a + b, 0);
  // Empty bonds take the rest first. Too much comes off the last ones first.
  const order = left > 0 ? [...own].sort((a, b) => Number(a.cents > 0) - Number(b.cents > 0)) : [...own].reverse();
  for (const { code, cap } of order) {
    const now = out.get(code)!;
    const next = Math.max(0, Math.min(cap, now + left));
    out.set(code, next);
    left -= next - now;
  }
  return left ? null : out;
}

/** XLM that `cents` buys at the market's price, rounded down so the sale always covers it. */
export const xlmFor = (cents: number, xlm: Rate) => (centsToUnits(cents) * xlm.n) / xlm.d;
/** Stellar will not open an account that holds less than this. */
export const OPENING_XLM = ONE;
/** The smallest payment, in cents, that can open an account when it is split into `parts`. */
export const openingCents = (xlm: Rate) => Math.ceil(Number((OPENING_XLM * xlm.d * 1000n) / xlm.n) / 1e8) + 1;

export type Recipient = {
  /** What this address can hold right now. Everyone can hold XLM, so nobody has to do anything first. */
  gets: "USDC" | "XLM";
  /** The address has never been used, so the payment opens it. */
  opens: boolean;
  needsMemo: boolean;
  /** It accepts USDC, but its owner set a limit that this payment would pass. */
  full?: boolean;
};
export async function lookUp(address: string, cents: number): Promise<Recipient> {
  if (address === USDC.issuer) return { gets: "USDC", opens: false, needsMemo: false };
  const inside = accountInside(address);
  const b = await getBalances(inside ?? address);
  const k = keyOf(USDC);
  const room = k in b.tokens && toUnits(b.limits[k]) - toUnits(b.tokens[k]) >= centsToUnits(cents);
  return { gets: room ? "USDC" : "XLM", opens: !b.exists, needsMemo: !inside && !!b.needsMemo, full: !room && k in b.tokens };
}

export type Problem = { title: string; text: string; /** The bond that caused it, if one did. */ code?: Source };
/** A contract call does everything or nothing, and a price past its limit is the usual reason for nothing. */
const CANCELLED: Problem = {
  title: "The payment was cancelled",
  text: "The price probably moved past your limit while you were paying, so nothing was sold and nothing was sent. Review the payment and try again.",
};
/** Turns a network answer into words. `parts` is used to name the bond that stopped the payment. */
export function explain(e: unknown, parts: Part[] = [], nameOf: (c: Source) => string = (c) => c): Problem {
  const { tx, ops } = failureOf(e);
  const i = ops.findIndex((o) => o !== "op_success");
  const code = parts[i]?.code;
  const bond = code && nameOf(code);
  switch (ops[i]) {
    case "op_over_source_max":
      return {
        code,
        title: "The price moved",
        text: `${bond ?? "One of your bonds"} went past your price limit while you were paying, so we cancelled everything. You still have all your bonds.`,
      };
    case "op_too_few_offers":
      return {
        code,
        title: "No buyers right now",
        text: `Nobody is buying ${bond ?? "this bond"} at the moment. Nothing was sold.`,
      };
    case "op_underfunded":
      return {
        code,
        title: "Not enough bonds",
        text: `You do not have enough ${bond ?? "bonds"} for this. Nothing was sold.`,
      };
    case "op_low_reserve":
      return {
        title: "This amount is too small",
        text: "This wallet is new, and Stellar only makes a wallet active when it gets at least 1 XLM. Send a little more. Nothing was sold.",
      };
    case "op_already_exists":
    case "op_no_destination":
    case "op_no_trust":
    case "op_line_full":
      return {
        title: "Their wallet just changed",
        text: "Something changed in their wallet while you were paying. Nothing was sold. Review the payment and try again.",
      };
    case "function_trapped":
    case "resource_limit_exceeded":
      return CANCELLED;
  }
  if (tx === "tx_bad_auth" || tx === "tx_bad_auth_extra")
    return {
      title: "Wrong network",
      text: "Your wallet approved this for another network. Switch it to testnet and try again.",
    };
  if (tx === "tx_bad_seq")
    return { title: "Please try again", text: "Another payment from this wallet went first. Nothing was sold." };
  if (tx === "tx_too_late")
    return {
      title: "That took too long",
      text: "The approval expired. Nothing was sold. Review the payment and try again.",
    };
  if (tx === "tx_insufficient_balance" || tx === "tx_insufficient_fee")
    return {
      title: "Not enough test XLM",
      text: "Stellar charges a tiny fee in XLM, and your wallet has run out of it. Nothing was sold.",
    };
  const message = e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? "");
  if (/HostError/.test(message)) return CANCELLED;
  if (/reject|declin|denied|cancel|closed/i.test(message))
    return { title: "You did not approve it", text: "Nothing was sold. You can try again whenever you like." };
  if (/fetch|network|timeout|timed out|aborted|load failed/i.test(message))
    return {
      title: "Connection problem",
      text: "We could not reach the network. Check your connection, then look at Activity before you try again.",
    };
  return {
    title: "The payment did not go through",
    text: "Something went wrong on the test network. Look at Activity before you try again.",
  };
}
