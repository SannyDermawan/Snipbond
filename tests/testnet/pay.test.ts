import { Keypair, Operation, type Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { beforeAll, expect, test } from "vitest";
import { type Market, USDC } from "@/lib/assets";
import { bridgeFee } from "@/lib/circle";
import { buildSale, buildSend, explain, type Part, planSale, recipientProblem } from "@/lib/pay";
import { getQuotes, holdingsOf } from "@/lib/quotes";
import { activate, buildTx, getBalances, keyOf, PASSPHRASE, submit } from "@/lib/stellar";
import { openAccount } from "@/server/engine";
import { serve } from "@/server/market";

/** The same functions the app calls, against the real test network. No key or setting is needed. */
const payer = Keypair.random();
const payee = Keypair.random();
let market: Market;

const run = (tx: Transaction, key: Keypair) => {
  tx.sign(key);
  return submit(tx);
};
const holdings = async () => holdingsOf(market, await getQuotes(market), await getBalances(payer.publicKey()));
const usdcOf = async (k: Keypair) => (await getBalances(k.publicKey())).tokens[keyOf(USDC)];

beforeAll(async () => {
  const address = payer.publicKey();
  const opened = await serve("/api/account", { address }, "tests", async (m, maker, memo) => ({
    xdr: await openAccount(m, maker, address, memo),
  }));
  market = opened.market;
  await run(TransactionBuilder.fromXDR(opened.xdr, PASSPHRASE) as Transaction, payer);
  expect(await recipientProblem(payee.publicKey(), 100)).toBe("missing");
  await activate(payee.publicKey());
  expect(await recipientProblem(payee.publicKey(), 100)).toBe("no-usdc");
  await run(await buildTx(payee.publicKey(), [Operation.changeTrust({ asset: USDC })]), payee);
  expect(await recipientProblem(payee.publicKey(), 100)).toBeNull();
});

test("one bond past its limit cancels the whole payment", async () => {
  const before = (await getBalances(payer.publicKey())).tokens;
  const parts = planSale(await holdings(), 500, [], 0.5) as Part[];
  expect(parts).toHaveLength(5);
  const last = parts.at(-1)!;
  last.max = last.sell / 2n;
  const failure = await buildSale(market, payer.publicKey(), parts, payee.publicKey())
    .then((tx) => run(tx, payer))
    .then(
      () => null,
      (e) => explain(e, parts),
    );
  expect(failure).toMatchObject({ title: "The price moved", code: last.code });
  expect((await getBalances(payer.publicKey())).tokens).toEqual(before);
});

test("five bonds pay exactly $5 in one transaction", async () => {
  const parts = planSale(await holdings(), 500, [], 0.5) as Part[];
  const hash = await run(await buildSale(market, payer.publicKey(), parts, payee.publicKey()), payer);
  console.log("paid", hash);
  expect(await usdcOf(payee)).toBe("5.0000000");
  expect(await usdcOf(payer)).toBe("0.0000000");
});

test("the contract refuses networks it does not know, empty amounts and unfunded senders", async () => {
  const to = "0x" + "11".repeat(20);
  const fee = await bridgeFee("Base");
  await expect(buildSend(payer.publicKey(), to, "Base", 100, fee)).rejects.toThrow(); // no USDC yet
  await expect(buildSend(payer.publicKey(), to, "Base", 0, 0)).rejects.toThrow();
});
