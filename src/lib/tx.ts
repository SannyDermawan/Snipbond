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
  scValToNative,
  type Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { assetOf, CONTRACT_ID, keyOf, type Market, POOLED, ROUTER_ID, routeOf, type Token, USDC } from "./assets";
import { bridgeRecipient } from "./bridge";
import { getBalances, loadAccount, PASSPHRASE, submitXdr } from "./horizon";
import { centsToUnits, fromUnits, type Rate, toUnits, withLimit } from "./money";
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

const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
const contractOf = (t: Token) => toAsset(t).contractId(PASSPHRASE);
/** One bond to sell inside the contract call: exactly this much USDC, for at most `max` of the token. */
export type PoolSale = { token: string; usdc: string; max: string };
/**
 * The same sale through Soroswap's pools, where the contract can sell the bonds and send the dollars under one
 * approval. Null when a bond has no pool there, or when the pool would take more of it than was agreed.
 */
export async function inOneGo(
  m: Market,
  from: string,
  parts: Part[],
  limit: number,
): Promise<{ parts: Part[]; sales: PoolSale[] } | null> {
  const bonds = parts.filter((p) => p.code !== "USDC");
  if (m.mode !== "public" || !bonds.length || !bonds.every((p) => POOLED.includes(p.code))) return null;
  const soroban = new rpc.Server(RPC_URL);
  const { tokens } = await getBalances(from);
  const out = await Promise.all(
    parts.map(async (p) => {
      if (p.code === "USDC") return { part: p };
      const token = contractOf(assetOf(m, p.code));
      const usdc = centsToUnits(p.cents);
      const path = xdr.ScVal.scvVec([token, contractOf(USDC)].map((a) => new Address(a).toScVal()));
      const question = new TransactionBuilder(new Account(m.maker, "0"), { fee: FEE, networkPassphrase: PASSPHRASE })
        .addOperation(new Contract(ROUTER_ID).call("router_get_amounts_in", i128(usdc), path))
        .setTimeout(30)
        .build();
      const answer = await soroban.simulateTransaction(question);
      if (!rpc.Api.isSimulationSuccess(answer)) return null;
      const [sell] = scValToNative(answer.result!.retval) as bigint[];
      if (sell <= 0n || sell > p.max) return null;
      const roomy = withLimit(sell, limit);
      // The contract takes the most it may sell and gives the rest back, so the wallet has to hold that much.
      const has = toUnits(tokens[keyOf(assetOf(m, p.code))] ?? "0");
      const max = [roomy, p.max, has].reduce((a, b) => (a < b ? a : b));
      if (sell > max) return null;
      return { part: { ...p, sell, max }, sale: { token, usdc: String(usdc), max: String(max) } };
    }),
  );
  if (out.some((x) => !x)) return null;
  return { parts: out.map((x) => x!.part), sales: out.flatMap((x) => x!.sale ?? []) };
}

/**
 * The contract call that hands USDC to Circle. `cents` is what arrives, `fee` goes on top. With `sales`, the
 * contract sells those bonds first, in the same call.
 */
export async function buildSend(
  from: string,
  to: string,
  network: Remote,
  cents: number,
  fee: number,
  sales?: PoolSale[],
): Promise<Transaction> {
  const { recipient, owner } = bridgeRecipient(to);
  const call = new Contract(CONTRACT_ID).call(
    sales ? "sell_and_send" : "send",
    new Address(from).toScVal(),
    ...(sales
      ? [
          xdr.ScVal.scvVec(
            sales.map((s) =>
              nativeToScVal(
                { max_in: BigInt(s.max), token: new Address(s.token), usdc: BigInt(s.usdc) },
                { type: { max_in: ["symbol", "i128"], token: ["symbol"], usdc: ["symbol", "i128"] } },
              ),
            ),
          ),
        ]
      : []),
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
      // A price that moved too far does not come back by asking again and again.
      if (i === (sales ? 1 : 4)) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}
