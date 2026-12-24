import {
  Asset,
  BASE_FEE,
  Horizon,
  type Operation as Op,
  Operation,
  rpc,
  type Transaction,
  TransactionBuilder,
  type xdr,
} from "@stellar/stellar-sdk";

/**
 * The only network this code knows. There is no mainnet setting to switch on: every
 * transaction is built for, and checked against, this passphrase.
 */
export const PASSPHRASE = "Test SDF Network ; September 2015";
export const HORIZON_URL = "https://horizon-testnet.stellar.org";
export const RPC_URL = "https://soroban-testnet.stellar.org";
export const FRIENDBOT_URL = "https://friendbot.stellar.org";
export const horizon = new Horizon.Server(HORIZON_URL);
export const soroban = new rpc.Server(RPC_URL);
export const explorerTx = (h: string) => `https://stellar.expert/explorer/testnet/tx/${h}`;

/** Most we are willing to pay per operation: 0.001 XLM. The network usually charges less. */
export const FEE = String(Number(BASE_FEE) * 100);

export type Balances = { exists: boolean; xlm: string; tokens: Record<string, string>; limits: Record<string, string> };
export const keyOf = (a: Asset) => (a.isNative() ? "native" : `${a.getCode()}:${a.getIssuer()}`);

export function readBalances(acc: Horizon.AccountResponse): Balances {
  const out: Balances = { exists: true, xlm: "0", tokens: {}, limits: {} };
  for (const b of acc.balances) {
    if (b.asset_type === "native") out.xlm = b.balance;
    else if ("asset_code" in b) {
      out.tokens[`${b.asset_code}:${b.asset_issuer}`] = b.balance;
      out.limits[`${b.asset_code}:${b.asset_issuer}`] = b.limit;
    }
  }
  return out;
}
export async function getBalances(address: string): Promise<Balances> {
  try {
    return readBalances(await horizon.loadAccount(address));
  } catch (e) {
    if (isNotFound(e)) return { exists: false, xlm: "0", tokens: {}, limits: {} };
    throw e;
  }
}
export const isNotFound = (e: unknown) => (e as { response?: { status?: number } })?.response?.status === 404;

export async function buildTx(
  source: string,
  ops: xdr.Operation[],
  seconds = 120,
  memo?: import("@stellar/stellar-sdk").Memo,
) {
  const b = new TransactionBuilder(await horizon.loadAccount(source), { fee: FEE, networkPassphrase: PASSPHRASE });
  for (const o of ops) b.addOperation(o);
  if (memo) b.addMemo(memo);
  return b.setTimeout(seconds).build();
}

/** Asks Friendbot for test XLM. Fine if the account is already active. */
export async function activate(address: string) {
  const r = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(address)}`);
  if (r.ok) return;
  if ((await getBalances(address)).exists) return;
  throw new Error("Friendbot did not activate the account");
}

/** Sends a classic transaction and waits for the ledger. Safe to repeat: same hash, same result. */
export async function submit(tx: Transaction): Promise<string> {
  const hash = toHex(tx.hash());
  for (let i = 0; ; i++) {
    try {
      return (await horizon.submitTransaction(tx)).hash;
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      if (status === 400) throw e;
      // A timeout or lost connection says nothing about the result, so ask the network first.
      const known = await horizon
        .transactions()
        .transaction(hash)
        .call()
        .catch(() => null);
      if (known) {
        if (known.successful) return hash;
        throw e;
      }
      if (i >= 4) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
}

export type Failure = { tx?: string; ops: string[] };
export function failureOf(e: unknown): Failure {
  const c = (
    e as { response?: { data?: { extras?: { result_codes?: { transaction?: string; operations?: string[] } } } } }
  )?.response?.data?.extras?.result_codes;
  return { tx: c?.transaction, ops: c?.operations ?? [] };
}
export type AnyOp = Op;
export { Asset, Operation };
export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
