import { createHmac } from "node:crypto";
import { type Keypair, Memo } from "@stellar/stellar-sdk";
import { list } from "../lib/horizon";
import { MarketError } from "./engine";

/** Free grants per day, for one visitor and for everyone. One account can also add only once a day: see addBonds. */
const PER_VISITOR = 40;
const PER_DAY = 800;
const today = () => new Date().toISOString().slice(0, 10);

/** The visitor as a one-way code that changes every day. Only this code is ever written down. */
export const visitorTag = (secret: Uint8Array, visitor: string, day = today()) =>
  createHmac("sha256", secret).update(`${day}|${visitor}`).digest();

function enforce(all: number, mine: number) {
  if (all >= PER_DAY) throw new MarketError("limit", "The test market has reached its limit for today.");
  if (mine >= PER_VISITOR) throw new MarketError("limit", "You have used all your free test bonds for today.");
}

/**
 * Every grant carries the visitor's code as its memo, so the public ledger is the counter.
 * That holds across every server the host starts, with no database to run or leak.
 */
export async function ledgerLimit(maker: Keypair, visitor: string): Promise<Memo> {
  const tag = visitorTag(maker.rawSecretKey(), visitor);
  const day = today();
  let [all, mine, cursor] = [0, 0, ""];
  for (let i = 0; i < 6; i++) {
    const page = await list<{ created_at: string; memo_type: string; memo?: string; paging_token: string }>(
      `/accounts/${maker.publicKey()}/transactions?order=desc&limit=200&cursor=${cursor}`,
    );
    const rows = page.filter((t) => t.created_at.startsWith(day));
    for (const t of rows) {
      if (t.memo_type !== "hash" || !t.memo) continue;
      all++;
      if (tag.equals(Buffer.from(t.memo, "base64"))) mine++;
    }
    if (rows.length < 200) break;
    cursor = rows[199].paging_token;
  }
  enforce(all, mine);
  return Memo.hash(tag);
}

const seen = new Map<string, number>();
/** On a developer's own machine a counter in memory is enough. */
export function memoryLimit(maker: Keypair, visitor: string): Memo {
  const tag = visitorTag(maker.rawSecretKey(), visitor);
  const key = tag.toString("hex");
  const mine = seen.get(key) ?? 0;
  enforce(
    [...seen.values()].reduce((a, b) => a + b, 0),
    mine,
  );
  seen.set(key, mine + 1);
  return Memo.hash(tag);
}
