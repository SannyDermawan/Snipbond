import { isCode } from "@/lib/assets";
import { addBonds, MarketError } from "@/server/engine";
import { answer, readBody, visitorOf } from "@/server/http";
import { serve } from "@/server/market";

export const maxDuration = 60;
/** Sends free test bonds to an account that already accepts them. */
export const POST = (r: Request) =>
  answer(async () => {
    const { address, code, cents } = await readBody(r);
    if (code !== "ALL" && !isCode(code)) throw new MarketError("input", "Choose a bond.");
    const amount = code === "ALL" ? 0 : Number(cents);
    return serve("/api/add", { address, code, cents: amount }, visitorOf(r), async (m, maker, memo) => ({
      hash: await addBonds(m, maker, address, code, amount, memo),
    }));
  });
