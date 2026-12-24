import { StrKey } from "@stellar/stellar-sdk";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { ed25519 } from "@noble/curves/ed25519.js";
import { EVM, type Network, SOLANA_USDC_MINT } from "./networks";

export type Kind = "Stellar" | "EVM" | "Solana" | "";
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const utf8 = (s: string) => new TextEncoder().encode(s);
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

export function base58Decode(s: string): Uint8Array | null {
  let n = 0n;
  for (const c of s) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) return null;
    n = n * 58n + BigInt(i);
  }
  const bytes: number[] = [];
  while (n > 0n) {
    bytes.unshift(Number(n & 255n));
    n >>= 8n;
  }
  for (const c of s) {
    if (c !== "1") break;
    bytes.unshift(0);
  }
  return Uint8Array.from(bytes);
}
export function base58Encode(b: Uint8Array): string {
  let n = b.length ? BigInt(`0x${hex(b)}`) : 0n;
  let s = "";
  while (n > 0n) {
    s = ALPHABET[Number(n % 58n)] + s;
    n /= 58n;
  }
  for (const x of b) {
    if (x) break;
    s = `1${s}`;
  }
  return s;
}

/** Mixed case EVM addresses carry a checksum, so a mistyped letter is caught. */
function evmOk(a: string) {
  const body = a.slice(2);
  if (body === body.toLowerCase() || body === body.toUpperCase()) return !/^0+$/.test(body);
  const h = hex(keccak_256(utf8(body.toLowerCase())));
  return [...body].every((c, i) => /\d/.test(c) || parseInt(h[i], 16) >= 8 === (c === c.toUpperCase()));
}

export function kind(a: string): Kind {
  if (StrKey.isValidEd25519PublicKey(a)) return "Stellar";
  if (/^0x[0-9a-fA-F]{40}$/.test(a)) return evmOk(a) ? "EVM" : "";
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) && base58Decode(a)?.length === 32) return "Solana";
  return "";
}
/** The network an address belongs to. EVM addresses work on several, so the sender picks one. */
export function networkOf(a: string, picked?: string): Network | "" {
  const k = kind(a);
  if (k === "EVM") return (EVM as string[]).includes(picked ?? "") ? (picked as Network) : "";
  return k;
}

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
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
