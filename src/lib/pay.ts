import {
  Address,
  Contract,
  nativeToScVal,
  Operation,
  type Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { bridgeRecipient } from "./address";
import { assetOf, type Code, CONTRACT_ID, type Market, routeOf, USDC } from "./assets";
import { bondsFor, centsToUnits, fromUnits, split, toUnits, withLimit } from "./money";
import { REMOTE, type Remote } from "./networks";
import type { Holding } from "./quotes";
import { buildTx, failureOf, FEE, getBalances, keyOf, PASSPHRASE, soroban, submit } from "./stellar";

/** What one bond contributes: dollars it pays, bonds sold at the quote, and the most it may sell. */
export type Part = { code: Code; cents: number; sell: bigint; max: bigint };

/** Works out which bonds to sell for `cents`. An empty `chosen` means all of them. Null means not enough. */
export function planSale(holdings: Holding[], cents: number, chosen: Code[], limit: number): Part[] | null {
  const usable = holdings.filter((h) => h.rate && (!chosen.length || chosen.includes(h.code)));
  const slices = split(
    cents,
    usable.map((h) => ({ code: h.code, cap: h.cents })),
  );
  return (
    slices?.map(({ code, cents: c }) => {
      const sell = bondsFor(centsToUnits(c), usable.find((h) => h.code === code)!.rate!);
      return { code, cents: c, sell, max: withLimit(sell, limit) };
    }) ?? null
  );
}

/** One operation per bond. Together in one transaction, so either all of them happen or none. */
export const saleOps = (m: Market, parts: Part[], destination: string) =>
  parts.map((p) =>
    Operation.pathPaymentStrictReceive({
      sendAsset: assetOf(m, p.code),
      sendMax: fromUnits(p.max),
      destination,
      destAsset: USDC,
      destAmount: fromUnits(centsToUnits(p.cents)),
      path: [routeOf(m)],
    }),
  );

export const buildSale = (m: Market, from: string, parts: Part[], destination: string) =>
  buildTx(from, saleOps(m, parts, destination));

export type RecipientProblem = "missing" | "no-usdc" | "full";
/** Checks that a Stellar address can take the payment, before anyone is asked to sign. */
export async function recipientProblem(address: string, cents: number): Promise<RecipientProblem | null> {
  if (address === USDC.getIssuer()) return null;
  const b = await getBalances(address);
  if (!b.exists) return "missing";
  const k = keyOf(USDC);
  if (!(k in b.tokens)) return "no-usdc";
  return toUnits(b.limits[k]) - toUnits(b.tokens[k]) < centsToUnits(cents) ? "full" : null;
}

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
  const draft = new TransactionBuilder(await soroban.getAccount(from), { fee: FEE, networkPassphrase: PASSPHRASE })
    .addOperation(call)
    .setTimeout(120)
    .build();
  return soroban.prepareTransaction(draft);
}

export { submit };

export type Problem = { title: string; text: string; /** The bond that caused it, if one did. */ code?: Code };
/** Turns a network answer into words. `parts` is used to name the bond that stopped the payment. */
export function explain(e: unknown, parts: Part[] = []): Problem {
  const { tx, ops } = failureOf(e);
  const i = ops.findIndex((o) => o !== "op_success");
  const code = parts[i]?.code;
  switch (ops[i]) {
    case "op_over_source_max":
      return {
        code,
        title: "The price moved",
        text: `${code ?? "A bond"} went past your price limit, so nothing was sold. You still have all your bonds.`,
      };
    case "op_too_few_offers":
      return {
        code,
        title: "No buyers right now",
        text: `Nobody is buying ${code ?? "this bond"} on the test market at the moment. Nothing was sold.`,
      };
    case "op_underfunded":
      return {
        code,
        title: "Not enough bonds",
        text: `You do not have enough ${code ?? "bonds"} for this. Nothing was sold.`,
      };
    case "op_no_destination":
      return {
        title: "This account is not open",
        text: "The address is valid, but nobody has opened it on Stellar testnet yet. Nothing was sold.",
      };
    case "op_no_trust":
      return {
        title: "They cannot receive USDC yet",
        text: "Ask them to add USDC in their Stellar wallet, then try again. Nothing was sold.",
      };
    case "op_line_full":
      return {
        title: "They cannot receive this much",
        text: "Their wallet has a limit on USDC. Try a smaller amount. Nothing was sold.",
      };
  }
  if (tx === "tx_bad_auth" || tx === "tx_bad_auth_extra")
    return {
      title: "Wrong network",
      text: "Your wallet signed for another network. Switch it to testnet and try again.",
    };
  if (tx === "tx_bad_seq")
    return { title: "Please try again", text: "Another payment from this wallet went first. Nothing was sold." };
  if (tx === "tx_too_late")
    return {
      title: "That took too long",
      text: "The approval expired. Nothing was sold. Review the payment and try again.",
    };
  if (tx === "tx_insufficient_balance" || tx === "tx_insufficient_fee")
    return { title: "Not enough test XLM", text: "Your account needs a little test XLM for the network fee." };
  const message = e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? "");
  if (/reject|declin|denied|cancel|closed/i.test(message))
    return { title: "You did not approve it", text: "Nothing was sold. You can try again whenever you like." };
  if (/fetch|network|timeout|timed out|aborted|load failed/i.test(message))
    return {
      title: "Connection problem",
      text: "We could not reach the network. Check your connection, then look at Activity before you try again.",
    };
  return {
    title: "The payment did not go through",
    text: "Something went wrong on the test network. Look at Activity before you try again.",
  };
}
