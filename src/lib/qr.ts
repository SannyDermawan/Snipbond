import { kind } from "./address";
import { parseCents } from "./money";
import type { Network } from "./networks";

/** What a QR code can fill in on the payment page. */
export type Read = { to: string; network?: Network; cents?: number; memo?: string };

/** Chain numbers, on the real networks and on the test networks that go by the same name here. */
const CHAINS: Record<string, Network> = {
  1: "Ethereum",
  11155111: "Ethereum",
  8453: "Base",
  84532: "Base",
  42161: "Arbitrum",
  421614: "Arbitrum",
  137: "Polygon",
  80002: "Polygon",
  43114: "Avalanche",
  43113: "Avalanche",
};

/** Stellar's own payment link (SEP-7). The amount counts only when it is in dollars. */
function stellarLink(text: string): URLSearchParams | null {
  const m = /^web\+stellar:pay\?(.+)$/is.exec(text);
  return m && new URLSearchParams(m[1]);
}
function memoIn(q: URLSearchParams) {
  const memo = q.get("memo") ?? "";
  // The other two kinds hold a code for machines, which this app does not send.
  return memo && /^(MEMO_TEXT|MEMO_ID)?$/.test(q.get("memo_type") ?? "") ? memo : undefined;
}

/** The address in a QR code, and what else it says. Null when it holds no address we can pay. */
export function readAddress(raw: string): Read | null {
  const text = raw.trim();
  const link = stellarLink(text);
  if (link) {
    const to = link.get("destination") ?? "";
    if (kind(to) !== "Stellar") return null;
    const cents = link.get("asset_code") === "USDC" ? parseCents(link.get("amount") ?? "") : 0;
    return { to, cents: cents || undefined, memo: memoIn(link) };
  }
  const evm = /^ethereum:(?:pay-)?(0x[0-9a-f]{40})(?:@(\d+))?(?:\/(\w+))?(?:\?(.*))?$/is.exec(text);
  if (evm) {
    const [, target, chain, call, query] = evm;
    // In a token payment the first address is the token's contract, never the person.
    const to = call ? (call === "transfer" ? (new URLSearchParams(query).get("address") ?? "") : "") : target;
    return kind(to) === "EVM" ? { to, network: CHAINS[chain] } : null;
  }
  const to = text.replace(/^(solana|stellar):/i, "").split("?")[0];
  return kind(to) ? { to } : null;
}

/** The memo in a QR code. Exchanges show it as a code of its own. Null when it holds an address instead. */
export function readMemo(raw: string): string | null {
  const text = raw.trim();
  const link = stellarLink(text);
  if (link) return memoIn(link) ?? null;
  return !text || kind(text) || /^[a-z][a-z0-9+.-]*:/i.test(text) ? null : text;
}
