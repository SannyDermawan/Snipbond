import { REMOTE, type Remote } from "./networks";
import { feeCents } from "./money";

/** Circle's public test API. No key needed. Stellar is domain 27. */
const API = "https://iris-api-sandbox.circle.com/v2";

async function get(path: string) {
  const r = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(12_000) });
  // Circle answers 404 until it has seen the transaction.
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Circle answered ${r.status}`);
  return r.json();
}

/** Live forwarding fee in whole cents, always rounded up. */
export async function bridgeFee(n: Remote): Promise<number> {
  const setup = n === "Solana" ? "&includeRecipientSetup=true" : "";
  const rows = (await get(`/burn/USDC/fees/27/${REMOTE[n].domain}?forward=true${setup}`)) as
    { finalityThreshold: number; forwardFee?: { high?: number } }[] | null;
  const micro = rows?.find((r) => r.finalityThreshold === 2000)?.forwardFee?.high;
  if (typeof micro !== "number" || micro < 0) throw new Error("Circle did not return a fee");
  return feeCents(micro);
}

export type Transfer = { state: "waiting" | "sending" | "done" | "failed"; destinationTx?: string };
export async function transferStatus(hash: string): Promise<Transfer> {
  const body = (await get(`/messages/27?transactionHash=${hash}`)) as {
    messages?: { status?: string; forwardState?: string; forwardTxHash?: string }[];
  } | null;
  const m = body?.messages?.[0];
  if (!m) return { state: "waiting" };
  if (m.forwardTxHash) return { state: "done", destinationTx: m.forwardTxHash };
  if (/FAIL/i.test(m.forwardState ?? "")) return { state: "failed" };
  return { state: m.status === "complete" ? "sending" : "waiting" };
}
