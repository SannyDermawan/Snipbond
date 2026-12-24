import { openAccount } from "@/server/engine";
import { answer, readBody, visitorOf } from "@/server/http";
import { serve } from "@/server/market";

export const maxDuration = 60;
/** Prepares the transaction that opens and fills a test account. The browser signs and sends it. */
export const POST = (r: Request) =>
  answer(async () => {
    const { address } = await readBody(r);
    return serve("/api/account", { address }, visitorOf(r), async (m, maker, memo) => ({
      xdr: await openAccount(m, maker, address, memo),
    }));
  });
