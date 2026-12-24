import { sha256 } from "@noble/hashes/sha2.js";
import { ed25519 } from "@noble/curves/ed25519.js";
import { base58Decode, kind } from "./address";
import { SOLANA_USDC_MINT } from "./networks";

const utf8 = (s: string) => new TextEncoder().encode(s);
function onCurve(b: Uint8Array) {
  try {
    ed25519.Point.fromBytes(b);
    return true;
  } catch {
    return false;
  }
}
/** The wallet's USDC account on Solana, worked out the way the Solana token program does. */
export function solanaTokenAccount(wallet: Uint8Array): Uint8Array {
  const token = base58Decode("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")!;
  const associated = base58Decode("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")!;
  const mint = base58Decode(SOLANA_USDC_MINT)!;
  for (let bump = 255; bump >= 0; bump--) {
    const h = sha256(
      Uint8Array.from([...wallet, ...token, ...mint, bump, ...associated, ...utf8("ProgramDerivedAddress")]),
    );
    if (!onCurve(h)) return h;
  }
  throw new Error("No token account for this wallet");
}

/** The 32 byte values the contract takes. `owner` is only set for Solana. */
export function bridgeRecipient(address: string): { recipient: Uint8Array; owner: Uint8Array | null } {
  if (kind(address) === "EVM") {
    const out = new Uint8Array(32);
    for (let i = 0; i < 20; i++) out[12 + i] = parseInt(address.slice(2 + i * 2, 4 + i * 2), 16);
    return { recipient: out, owner: null };
  }
  if (kind(address) === "Solana") {
    const owner = base58Decode(address)!;
    // A token account or program address is not a wallet, so nobody could spend what lands there.
    if (!onCurve(owner)) throw new Error("This is not a Solana wallet address.");
    return { recipient: solanaTokenAccount(owner), owner };
  }
  throw new Error("Not an address on another network");
}
