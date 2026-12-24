import { currentMarket } from "@/server/market";

export const dynamic = "force-dynamic";
/** Which test market this server uses, and how far a practice market has come. */
export const GET = () => Response.json(currentMarket());
