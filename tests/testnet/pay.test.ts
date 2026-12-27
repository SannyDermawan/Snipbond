import { Account, Keypair, MuxedAccount, Operation, type Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { beforeAll, expect, test } from "vitest";
import { keyOf, type Market, USDC } from "@/lib/assets";
import { bridgeFee } from "@/lib/circle";
import { heldFor, heldIdOf } from "@/lib/held";
import { getHistory } from "@/lib/history";
import { activate, getBalances, PASSPHRASE } from "@/lib/horizon";
import { fromUnits } from "@/lib/money";
import { explain, lookUp, openingCents, type Part, planSale, xlmFor } from "@/lib/pay";
import { getQuotes, holdingsOf } from "@/lib/quotes";
import { buildHeld, buildSale, buildSend, buildTakeBack, buildTx, buildXlmSale, submit, toAsset } from "@/lib/tx";
import { addBonds, openAccount, prepareClaim } from "@/server/engine";
import { serve } from "@/server/market";

/** The same functions the app calls, against the real test network. No key or setting is needed. */
const payer = Keypair.random();
const payee = Keypair.random();
const me = payer.publicKey();
let market: Market;

const run = (tx: Transaction, key: Keypair) => {
  tx.sign(key);
  return submit(tx);
};
const holdings = async () => holdingsOf(market, await getQuotes(market), await getBalances(me));
const usdcOf = async (k: Keypair) => (await getBalances(k.publicKey())).tokens[keyOf(USDC)];

beforeAll(async () => {
  const opened = await serve("/api/account", { address: me }, "tests", async (m, maker, memo) => ({
    xdr: await openAccount(m, maker, me, memo),
  }));
  market = opened.market;
  await run(TransactionBuilder.fromXDR(opened.xdr, PASSPHRASE) as Transaction, payer);
});

test("a new account starts with nothing, and Add fills it", async () => {
  expect((await holdings()).every((h) => h.units === 0n)).toBe(true);
  expect(await getHistory(me, market)).toEqual([]);
  await serve("/api/add", { address: me, code: "ALL", cents: 0 }, "tests", async (m, maker, memo) => ({
    hash: await addBonds(m, maker, me, "ALL", 0, memo),
  }));
  expect((await holdings()).filter((h) => h.code !== "USDC").map((h) => h.cents)).toEqual([200, 200, 200, 200, 200]);
  // The payments below need more than the mix.
  await serve("/api/add", { address: me, code: "USDY", cents: 1000 }, "tests", async (m, maker, memo) => ({
    hash: await addBonds(m, maker, me, "USDY", 1000, memo),
  }));
  expect((await holdings()).filter((h) => h.cents).length).toBe(5);
});

test("an address nobody opened gets XLM in one transaction, without doing anything", async () => {
  const to = payee.publicKey();
  expect(await lookUp(to, 100)).toEqual({ gets: "XLM", opens: true, needsMemo: false, full: false });
  const { xlm } = await getQuotes(market);
  const parts = planSale(await holdings(), 100, [], 0.5) as Part[];
  const hash = await run(await buildXlmSale(market, me, parts, to, true, xlm!.rate), payer);
  const expected = fromUnits(parts.reduce((t, p) => t + xlmFor(p.cents, xlm!.rate), 0n));
  console.log("opened", to, hash, expected, "XLM");
  expect((await getBalances(to)).xlm).toBe(expected);
  expect((await getHistory(me, market))[0]).toMatchObject({ kind: "pay", hash, to, opened: true, xlm: expected });
  expect((await getHistory(to, market))[0]).toMatchObject({ kind: "receive", hash, from: me, xlm: expected });
});

test("too little to open an account cancels everything", async () => {
  const { xlm } = await getQuotes(market);
  const least = openingCents(xlm!.rate);
  const before = (await getBalances(me)).tokens;
  const parts = planSale(await holdings(), least - 5, ["TESOURO"], 0.5) as Part[];
  const fresh = Keypair.random().publicKey();
  const failure = await run(await buildXlmSale(market, me, parts, fresh, true, xlm!.rate), payer).then(
    () => null,
    (e) => explain(e, parts),
  );
  expect(failure).toMatchObject({ title: "This amount is too small" });
  expect((await getBalances(me)).tokens).toEqual(before);
  const enough = planSale(await holdings(), least, ["TESOURO"], 0.5) as Part[];
  await run(await buildXlmSale(market, me, enough, fresh, true, xlm!.rate), payer);
});

test("an open account without USDC gets XLM too", async () => {
  const other = Keypair.random();
  await activate(other.publicKey());
  expect(await lookUp(other.publicKey(), 100)).toEqual({ gets: "XLM", opens: false, needsMemo: false, full: false });
  const { xlm } = await getQuotes(market);
  const before = (await getBalances(other.publicKey())).xlm;
  const parts = planSale(await holdings(), 100, ["USDY", "TESOURO"], 0.5) as Part[];
  const hash = await run(await buildXlmSale(market, me, parts, other.publicKey(), false, xlm!.rate), payer);
  const got = Number((await getBalances(other.publicKey())).xlm) - Number(before);
  console.log("no USDC line", other.publicKey(), hash, got, "XLM");
  expect(got).toBeCloseTo(Number(fromUnits(parts.reduce((t, p) => t + xlmFor(p.cents, xlm!.rate), 0n))), 6);
});

test("one bond past its limit cancels the whole payment", async () => {
  const to = payee.publicKey();
  await run(await buildTx(to, [Operation.changeTrust({ asset: toAsset(USDC) })]), payee);
  expect((await lookUp(to, 100)).gets).toBe("USDC");
  const before = (await getBalances(me)).tokens;
  const parts = planSale(await holdings(), 500, [], 0.5) as Part[];
  const last = parts.at(-1)!;
  last.max = last.sell / 2n;
  const failure = await run(await buildSale(market, me, parts, to), payer).then(
    () => null,
    (e) => explain(e, parts),
  );
  expect(failure).toMatchObject({ title: "The price moved", code: last.code });
  expect((await getBalances(me)).tokens).toEqual(before);
});

test("five bonds pay exactly $5 in one transaction", async () => {
  const parts = planSale(await holdings(), 500, [], 0.5) as Part[];
  console.log("paid", await run(await buildSale(market, me, parts, payee.publicKey(), "invoice 7"), payer));
  expect(await usdcOf(payee)).toBe("5.0000000");
  expect(await usdcOf(payer)).toBe("0.0000000");
});

test("an address that starts with M is paid with its number", async () => {
  const to = new MuxedAccount(new Account(payee.publicKey(), "0"), "12345").accountId();
  expect(await lookUp(to, 100)).toEqual({ gets: "USDC", opens: false, needsMemo: false, full: false });
  const before = Number(await usdcOf(payee));
  const parts = planSale(await holdings(), 100, ["TESOURO", "USDY"], 0.5) as Part[];
  const hash = await run(await buildSale(market, me, parts, to), payer);
  console.log("muxed", to, hash);
  expect(Number(await usdcOf(payee)) - before).toBeCloseTo(1, 6);
  expect((await getHistory(me, market))[0]).toMatchObject({ kind: "pay", hash, to, usd: "1.0000000" });
});

test("the contract refuses networks it does not know, empty amounts and unfunded senders", async () => {
  const to = "0x" + "11".repeat(20);
  const fee = await bridgeFee("Base");
  await expect(buildSend(me, to, "Base", 100, fee)).rejects.toThrow(); // no USDC yet
  await expect(buildSend(me, to, "Base", 0, 0)).rejects.toThrow();
});

test("USDC kept for a new address is collected with one approval and no XLM", async () => {
  const other = Keypair.random();
  const to = other.publicKey();
  const parts = planSale(await holdings(), 100, ["USDY", "TESOURO"], 0.5) as Part[];
  const { tx, id } = await buildHeld(market, me, parts, to);
  const sent = await run(tx, payer);
  expect(await heldFor(to)).toMatchObject([{ id, amount: "1.0000000", from: me }]);
  const entry = (await getHistory(me, market))[0];
  expect(entry).toMatchObject({ kind: "pay", hash: sent, to, usd: "1.0000000" });
  expect(await heldIdOf(entry.heldBy!)).toBe(id);

  const ask = (address: string) =>
    serve("/api/claim", { address, id }, "tests", async (_m, maker, memo) => ({
      xdr: await prepareClaim(maker, address, id, memo),
    }));
  await expect(ask(payee.publicKey())).rejects.toThrow("Nothing is waiting");
  const { xdr } = await ask(to);
  const hash = await run(TransactionBuilder.fromXDR(xdr, PASSPHRASE) as Transaction, other);
  console.log("kept", sent, "collected", hash, "by", to);
  expect(await usdcOf(other)).toBe("1.0000000");
  expect((await getHistory(to, market))[0]).toMatchObject({ kind: "receive", from: me, usd: "1.0000000" });
  expect((await lookUp(to, 100)).gets).toBe("USDC");
});

test("the sender can take back what nobody collected", async () => {
  const parts = planSale(await holdings(), 50, ["USDY"], 0.5) as Part[];
  const { tx, id } = await buildHeld(market, me, parts, Keypair.random().publicKey());
  await run(tx, payer);
  await run(await buildTakeBack(me, id), payer);
  expect(await usdcOf(payer)).toBe("0.5000000");
  expect((await getHistory(me, market))[0]).toMatchObject({ kind: "back", usd: "0.5000000" });
});

test("scarce test bonds go back into the market", async () => {
  const rare = (await holdings()).filter((h) => ["USTRY", "CETES", "GILTS"].includes(h.code) && h.cents);
  const parts = planSale(rare, rare.reduce((t, h) => t + h.cents, 0), rare.map((h) => h.code), 0.5) as Part[];
  await run(await buildSale(market, me, parts, payee.publicKey()), payer);
  expect((await holdings()).filter((h) => ["USTRY", "CETES", "GILTS"].includes(h.code) && h.cents)).toEqual([]);
});
