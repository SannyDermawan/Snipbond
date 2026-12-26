/** Everything that builds a transaction. Loaded only when there is something to sign, because the library is large. */
import {
  Account,
  Address,
  Asset,
  Claimant,
  Contract,
  Memo,
  nativeToScVal,
  Operation,
  rpc,
  type Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { assetOf, CONTRACT_ID, keyOf, type Market, routeOf, type Token, USDC } from "./assets";
import { bridgeRecipient } from "./bridge";
import { getBalances, loadAccount, PASSPHRASE, submitXdr } from "./horizon";
import { centsToUnits, fromUnits, type Rate } from "./money";
import { REMOTE, type Remote } from "./networks";
import { type Part, xlmFor } from "./pay";

export const RPC_URL = "https://soroban-testnet.stellar.org";
/** Most we are willing to pay per operation: 0.001 XLM. The network usually charges less. */
export const FEE = "10000";
export const toAsset = (t: Token) => new Asset(t.code, t.issuer);

export async function buildTx(source: string, ops: xdr.Operation[], seconds = 120, memo?: Memo) {
  const account = new Account(source, (await loadAccount(source)).sequence);
  const b = new TransactionBuilder(account, { fee: FEE, networkPassphrase: PASSPHRASE });
  for (const o of ops) b.addOperation(o);
  if (memo) b.addMemo(memo);
  return b.setTimeout(seconds).build();
}
export const hashOf = (tx: Transaction) => Array.from(tx.hash(), (x) => x.toString(16).padStart(2, "0")).join("");
export const submit = (tx: Transaction) => submitXdr(tx.toXDR(), hashOf(tx));

/** Digits are a numeric memo, anything else is text. Exchanges use one or the other. */
const memoOf = (m?: string) => (!m ? undefined : /^\d{1,19}$/.test(m) ? Memo.id(m) : Memo.text(m));

/** One operation per bond. Together in one transaction, so either all of them happen or none. */
export const saleOps = (m: Market, from: string, parts: Part[], destination: string) =>
  parts.flatMap((p) => {
    const destAmount = fromUnits(centsToUnits(p.cents));
    // Dollars that are already in the wallet have nothing to sell.
    if (p.code === "USDC")
      return destination === from ? [] : [Operation.payment({ destination, asset: toAsset(USDC), amount: destAmount })];
    return [
      Operation.pathPaymentStrictReceive({
        sendAsset: toAsset(assetOf(m, p.code)),
        sendMax: fromUnits(p.max),
        destination,
        destAsset: toAsset(USDC),
        destAmount,
        path: [toAsset(routeOf(m))],
      }),
    ];
  });
export const buildSale = (m: Market, from: string, parts: Part[], destination: string, memo?: string) =>
  buildTx(from, saleOps(m, from, parts, destination), 120, memoOf(memo));

/**
 * For someone who cannot hold USDC yet: the same sale, delivered as XLM. Every Stellar address can hold
 * XLM. If the address is not open, the last operation opens it with exactly what the bonds were sold for.
 */
export function buildXlmSale(
  m: Market,
  from: string,
  parts: Part[],
  to: string,
  opens: boolean,
  xlm: Rate,
  memo?: string,
) {
  let total = 0n;
  const ops = parts.map((p) => {
    if (p.code === "USDC") throw new Error("Dollars cannot be turned into XLM here");
    const amount = xlmFor(p.cents, xlm);
    total += amount;
    return Operation.pathPaymentStrictReceive({
      sendAsset: toAsset(assetOf(m, p.code)),
      sendMax: fromUnits(p.max),
      destination: opens ? from : to,
      destAsset: Asset.native(),
      destAmount: fromUnits(amount),
      path: [toAsset(routeOf(m))],
    });
  });
  if (opens) ops.push(Operation.createAccount({ destination: to, startingBalance: fromUnits(total) }));
  return buildTx(from, ops, 120, memoOf(memo));
}

const claimant = (a: string) => new Claimant(a, Claimant.predicateUnconditional());
/**
 * USDC for someone whose wallet cannot hold it yet, kept on Stellar in their name. Only they can collect
 * it, or the sender can take it back while it waits. Nobody else can touch it, us included.
 */
export async function buildHeld(m: Market, from: string, parts: Part[], to: string) {
  const b = await getBalances(from);
  const asset = toAsset(USDC);
  const ops = [
    ...(keyOf(USDC) in b.tokens ? [] : [Operation.changeTrust({ asset })]),
    ...saleOps(m, from, parts, from),
    Operation.createClaimableBalance({
      asset,
      amount: fromUnits(centsToUnits(parts.reduce((t, p) => t + p.cents, 0))),
      claimants: [claimant(to), claimant(from)],
    }),
  ];
  const tx = await buildTx(from, ops);
  return { tx, id: tx.getClaimableBalanceId(ops.length - 1) };
}
export const buildTakeBack = (from: string, balanceId: string) =>
  buildTx(from, [Operation.claimClaimableBalance({ balanceId })]);

/** The contract call that hands USDC to Circle. `cents` is what arrives, `fee` goes on top. */
export async function buildSend(
  from: string,
  to: string,
  network: Remote,
  cents: number,
  fee: number,
): Promise<Transaction> {
  const { recipient, owner } = bridgeRecipient(to);
  const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
  const call = new Contract(CONTRACT_ID).call(
    "send",
    new Address(from).toScVal(),
    i128(centsToUnits(cents + fee)),
    i128(centsToUnits(fee)),
    nativeToScVal(REMOTE[network].domain, { type: "u32" }),
    xdr.ScVal.scvBytes(recipient),
    owner ? xdr.ScVal.scvBytes(owner) : xdr.ScVal.scvVoid(),
  );
  const soroban = new rpc.Server(RPC_URL);
  const known = BigInt((await loadAccount(from)).sequence);
  for (let i = 0; ; i++) {
    try {
      const account = await soroban.getAccount(from);
      // This server can be a moment behind, and would not see the dollars from the sale yet.
      if (BigInt(account.sequenceNumber()) < known) throw new Error("The network has not caught up yet");
      const draft = new TransactionBuilder(account, { fee: FEE, networkPassphrase: PASSPHRASE })
        .addOperation(call)
        .setTimeout(120)
        .build();
      return await soroban.prepareTransaction(draft);
    } catch (e) {
      if (i === 4) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}
