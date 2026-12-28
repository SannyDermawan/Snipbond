import { Keypair } from "@stellar/stellar-sdk";
import { PUBLIC_MARKET } from "@/lib/assets";
import { MarketError } from "@/server/engine";
import { answer } from "@/server/http";
import { keep } from "@/server/keeper";

export const maxDuration = 60;
export const dynamic = "force-dynamic";
const run = (dry: boolean) =>
  answer(async () => {
    const secret = process.env.MARKET_SECRET;
    if (!secret) throw new MarketError("stock", "Only the deployed site looks after the test market.");
    return keep(PUBLIC_MARKET, Keypair.fromSecret(secret), dry);
  });
/** What it would do now. Changes nothing. */
export const GET = () => run(true);
/** Does it. Anyone may call this: the limits count from the public ledger, so calling it often changes nothing. */
export const POST = () => run(false);
