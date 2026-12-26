/** Stellar's text form for keys: version byte, 32 bytes and a checksum, in base32. Small enough to load at once. */
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const ACCOUNT = 6 << 3;
const CONTRACT = 2 << 3;
const MUXED = 12 << 3;

function crc16(bytes: Uint8Array) {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}
function encode(version: number, key: Uint8Array) {
  const body = Uint8Array.from([version, ...key]);
  const crc = crc16(body);
  let bits = 0;
  let have = 0;
  let out = "";
  for (const b of [...body, crc & 255, crc >> 8]) {
    bits = (bits << 8) | b;
    for (have += 8; have >= 5; have -= 5) out += ALPHABET[(bits >> (have - 5)) & 31];
    bits &= 31;
  }
  // Longer keys do not fill their last letter.
  if (have) out += ALPHABET[(bits << (5 - have)) & 31];
  return out;
}
export const accountId = (key: Uint8Array) => encode(ACCOUNT, key);
export const contractId = (key: Uint8Array) => encode(CONTRACT, key);

/** The bytes inside, without version and checksum. Null when a letter is wrong or missing. */
function decode(version: number, length: number, s: string): Uint8Array | null {
  let bits = 0;
  let have = 0;
  const bytes: number[] = [];
  for (const c of s) {
    bits = ((bits << 5) | ALPHABET.indexOf(c)) & 0xfff;
    have += 5;
    if (have >= 8) {
      have -= 8;
      bytes.push((bits >> have) & 255);
    }
  }
  const key = Uint8Array.from(bytes.slice(1, length + 1));
  return encode(version, key) === s ? key : null;
}
export const isAccountId = (s: string) => /^G[A-Z2-7]{55}$/.test(s) && !!decode(ACCOUNT, 32, s);

/**
 * An address that starts with M is a normal account plus a number. Exchanges give one to each customer, so
 * they know whose money it is without a memo. Gives the account inside, or null for anything else.
 */
export function accountInside(s: string): string | null {
  const key = /^M[A-Z2-7]{68}$/.test(s) ? decode(MUXED, 40, s) : null;
  return key && accountId(key.slice(0, 32));
}
