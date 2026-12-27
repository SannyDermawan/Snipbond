import { StrKey } from "@stellar/stellar-sdk";
import { MarketError } from "./engine";

/** On the deployed site the host sets this header itself, so a visitor cannot fake it. */
export const visitorOf = (r: Request) => (r.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();

export async function readBody(r: Request): Promise<Record<string, unknown> & { address: string }> {
  const text = await r.text();
  if (text.length > 1000) throw new MarketError("input", "That request is too long.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new MarketError("input", "That request could not be read.");
  }
  const address = (body as { address?: unknown } | null)?.address;
  if (typeof address !== "string" || !StrKey.isValidEd25519PublicKey(address))
    throw new MarketError("input", "That is not a Stellar address.");
  return body as Record<string, unknown> & { address: string };
}

const STATUS: Record<MarketError["code"], number> = { input: 400, trust: 409, exists: 409, had: 409, limit: 429, stock: 503 };
/** Answers with JSON either way. Unexpected errors are logged without the request. */
export async function answer(run: () => Promise<object>) {
  try {
    return Response.json(await run());
  } catch (e) {
    if (e instanceof MarketError)
      return Response.json({ error: { code: e.code, message: e.message } }, { status: STATUS[e.code] });
    console.error("market", e instanceof Error ? e.message : "unknown error");
    return Response.json(
      { error: { code: "network", message: "Stellar testnet did not answer. Please try again." } },
      { status: 502 },
    );
  }
}
