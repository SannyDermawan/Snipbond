import { accountId, contractId } from "./strkey";

/**
 * Reads the few kinds of contract value our own `send` call uses, from the base64 the network shows.
 * Anything else comes back as undefined, which callers treat as "not ours".
 */
export function readValue(base64: string): string | number | bigint | Uint8Array | null | undefined {
  const b = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const v = new DataView(b.buffer);
  const bytes = (at: number) => b.slice(at + 4, at + 4 + v.getUint32(at));
  switch (v.getUint32(0)) {
    case 1: // void
      return null;
    case 3: // u32
      return v.getUint32(4);
    case 10: // i128
      return (v.getBigInt64(4) << 64n) + v.getBigUint64(12);
    case 13: // bytes
      return bytes(4);
    case 14: // string
    case 15: // symbol
      return new TextDecoder().decode(bytes(4));
    case 18: // address: an account (type 0, key type 0) or a contract (type 1)
      if (v.getUint32(4) === 0) return accountId(b.slice(12, 44));
      if (v.getUint32(4) === 1) return contractId(b.slice(8, 40));
  }
  return undefined;
}
