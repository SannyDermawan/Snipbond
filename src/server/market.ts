import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Keypair, type Memo } from "@stellar/stellar-sdk";
import prices from "../config/prices.json";
import { type Code, CODES, type Market, PUBLIC_MARKET, PUBLIC_SITE } from "../lib/assets";
import { buildPracticeMarket, MarketError } from "./engine";
import { ledgerLimit, memoryLimit } from "./limits";

/**
 * Where free test bonds come from.
 *
 * 1. The deployed site holds the market maker's key in MARKET_SECRET and serves bonds itself.
 * 2. A clone has no key, so it asks the deployed site.
 * 3. If the site is down, over its limit or out of stock, the clone builds its own practice
 *    market on testnet and keeps the throwaway keys in .snipbond/, which git ignores.
 */
const FILE = join(process.cwd(), ".snipbond", "market.json");
const usd = Object.fromEntries(CODES.map((c) => [c, prices.bonds[c].usd])) as Record<Code, string>;

type State = { progress: string; building: Promise<Local> | null };
type Local = { market: Market; secret: string };
// Next.js reloads modules while you edit, so the running build is kept outside the module.
const state = ((globalThis as { __snipbond?: State }).__snipbond ??= { progress: "", building: null });

const deployed = () => Boolean(process.env.VERCEL);
const readLocal = (): Local | null => (!deployed() && existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : null);

async function practice(): Promise<Local> {
  const saved = readLocal();
  if (saved) return saved;
  state.building ??= buildPracticeMarket(usd, prices.xlm.usd, (s) => (state.progress = s))
    .then((made) => {
      mkdirSync(join(process.cwd(), ".snipbond"), { recursive: true });
      writeFileSync(FILE, JSON.stringify(made, null, 2), { mode: 0o600 });
      return made;
    })
    .finally(() => {
      state.building = null;
      state.progress = "";
    });
  return state.building;
}

export const currentMarket = () => ({ market: readLocal()?.market ?? PUBLIC_MARKET, progress: state.progress });

type Work<T> = (m: Market, maker: Keypair, memo: Memo) => Promise<T>;
export type Granted<T> = T & { market: Market };

/** Runs `work` with whichever market can serve this visitor. `path` and `body` repeat the request to the deployed site. */
export async function serve<T extends object>(
  path: string,
  body: unknown,
  visitor: string,
  work: Work<T>,
): Promise<Granted<T>> {
  const secret = process.env.MARKET_SECRET;
  if (secret) {
    const maker = Keypair.fromSecret(secret);
    return { ...(await work(PUBLIC_MARKET, maker, await ledgerLimit(maker, visitor))), market: PUBLIC_MARKET };
  }
  if (deployed()) throw new MarketError("stock", "The test market is closed right now.");

  if (!readLocal()) {
    const remote = await relay<T>(path, body);
    if (remote) return remote;
  }
  const local = await practice();
  const maker = Keypair.fromSecret(local.secret);
  return { ...(await work(local.market, maker, memoryLimit(maker, visitor))), market: local.market };
}

/** Asks the deployed site. Null means "use the practice market instead". */
async function relay<T>(path: string, body: unknown): Promise<Granted<T> | null> {
  if (!PUBLIC_SITE || process.env.SNIPBOND_PUBLIC_MARKET === "off") return null;
  try {
    const r = await fetch(`${PUBLIC_SITE}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
    const reply = await r.json();
    if (r.ok) return { ...reply, market: PUBLIC_MARKET };
    // The visitor's own mistakes go back to them. Anything else is the market's problem.
    const code = reply?.error?.code;
    if (code === "input" || code === "exists" || code === "trust" || code === "had") throw new MarketError(code, reply.error.message);
  } catch (e) {
    if (e instanceof MarketError) throw e;
  }
  return null;
}
