import { HELD_ID } from "@/lib/held";
import { MarketError, prepareClaim } from "@/server/engine";
import { answer, readBody, visitorOf } from "@/server/http";
import { serve } from "@/server/market";

export const maxDuration = 60;
/** Prepares the transaction that collects USDC kept in someone's name. Their wallet signs and sends it. */
export const POST = (r: Request) =>
  answer(async () => {
    const { address, id } = await readBody(r);
    if (typeof id !== "string" || !HELD_ID.test(id)) throw new MarketError("input", "That is not a payment.");
    return serve("/api/claim", { address, id }, visitorOf(r), async (_m, maker, memo) => ({
      xdr: await prepareClaim(maker, address, id, memo),
    }));
  });
