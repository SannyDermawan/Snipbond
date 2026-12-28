/**
 * Reading from, and sending to, Stellar testnet with plain requests. There is no mainnet setting
 * to switch on. The large Stellar library is only loaded when something has to be signed (tx.ts).
 */
import { ask } from "./ask";

export const PASSPHRASE = "Test SDF Network ; September 2015";
export const HORIZON_URL = "https://horizon-testnet.stellar.org";
const FRIENDBOT_URL = "https://friendbot.stellar.org";
const EXPLORER = "https://stellar.expert/explorer/testnet";
export const explorerTx = (h: string) => `${EXPLORER}/tx/${h}`;
export const explorerAccount = (a: string) => `${EXPLORER}/account/${a}`;

type Codes = { transaction?: string; operations?: string[] };
export class HorizonError extends Error {
  constructor(
    public status: number,
    public codes: Codes = {},
  ) {
    super(`network ${status}`);
  }
}
export const isNotFound = (e: unknown) => e instanceof HorizonError && e.status === 404;
export type Failure = { tx?: string; ops: string[] };
export const failureOf = (e: unknown): Failure =>
  e instanceof HorizonError ? { tx: e.codes.transaction, ops: e.codes.operations ?? [] } : { ops: [] };

export async function read<T>(path: string, init?: RequestInit): Promise<T> {
  const url = HORIZON_URL + path;
  const r = await (init?.method === "POST" ? fetch(url, { cache: "no-store", ...init }) : ask(url, init));
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new HorizonError(r.status, body?.extras?.result_codes);
  return body as T;
}
/** One page of records. */
export const list = async <T>(path: string): Promise<T[]> =>
  (await read<{ _embedded: { records: T[] } }>(path))._embedded.records;

type AccountRow = {
  sequence: string;
  balances: { asset_type: string; asset_code?: string; asset_issuer?: string; balance: string; limit?: string }[];
  data?: Record<string, string>;
};
export const loadAccount = (address: string) => read<AccountRow>(`/accounts/${address}`);

export type Balances = {
  exists: boolean;
  xlm: string;
  tokens: Record<string, string>;
  limits: Record<string, string>;
  /** The owner says payments to this account need a memo, as exchanges do (SEP-29). */
  needsMemo?: boolean;
};
export function readBalances(row: AccountRow): Balances {
  const out: Balances = { exists: true, xlm: "0", tokens: {}, limits: {} };
  for (const b of row.balances) {
    if (b.asset_type === "native") out.xlm = b.balance;
    else if (b.asset_code) {
      out.tokens[`${b.asset_code}:${b.asset_issuer}`] = b.balance;
      out.limits[`${b.asset_code}:${b.asset_issuer}`] = b.limit ?? "0";
    }
  }
  if (row.data?.["config.memo_required"] === "MQ==") out.needsMemo = true;
  return out;
}
export async function getBalances(address: string): Promise<Balances> {
  try {
    return readBalances(await loadAccount(address));
  } catch (e) {
    if (isNotFound(e)) return { exists: false, xlm: "0", tokens: {}, limits: {} };
    throw e;
  }
}

/** Asks Friendbot for test XLM. Fine if the account is already active. */
export async function activate(address: string) {
  const r = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(address)}`);
  if (r.ok) return;
  if ((await getBalances(address)).exists) return;
  throw new Error("Friendbot did not activate the account");
}

/** What became of a transaction. Null when the network has never seen it. */
export const outcome = (hash: string) =>
  read<{ successful: boolean }>(`/transactions/${hash}`).then(
    (t) => (t.successful ? ("done" as const) : ("failed" as const)),
    (e) => {
      if (isNotFound(e)) return null;
      throw e;
    },
  );
/** The network refused it, so it did not happen and never will. Any other error leaves that open. */
export const isRefused = (e: unknown) => e instanceof HorizonError && e.status === 400;
/**
 * Finds out how an earlier attempt ended, by sending the very same transaction again if the network does not
 * know it. True: it went through. False: it never can, so a new one is safe. Throws while that is not certain.
 */
export async function finish(xdr: string, hash: string): Promise<boolean> {
  const known = await outcome(hash);
  if (known) return known === "done";
  try {
    await submitXdr(xdr, hash);
    return true;
  } catch (e) {
    if (!isRefused(e)) throw e;
    // The list of transactions can be a few seconds behind the account that refused a repeat.
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const late = await outcome(hash);
      if (late) return late === "done";
    }
    return false;
  }
}

/** Sends a signed transaction and waits for the ledger. Safe to repeat: same hash, same result. */
export async function submitXdr(xdr: string, hash: string): Promise<string> {
  for (let i = 0; ; i++) {
    try {
      const body = new URLSearchParams({ tx: xdr });
      return (await read<{ hash: string }>("/transactions", { method: "POST", body })).hash;
    } catch (e) {
      if (e instanceof HorizonError && e.status === 400) throw e;
      // A timeout or lost connection says nothing about the result, so ask the network first.
      const known = await read<{ successful: boolean }>(`/transactions/${hash}`).catch(() => null);
      if (known) {
        if (known.successful) return hash;
        throw e;
      }
      if (i >= 4) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
}
