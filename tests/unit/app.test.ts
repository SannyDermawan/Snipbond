import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { Keypair, nativeToScVal, Address, xdr } from "@stellar/stellar-sdk";
import { describe, expect, test } from "vitest";
import { base58Decode, base58Encode, bridgeRecipient, kind, networkOf, solanaTokenAccount } from "../../src/lib/address";
import { CONTRACT_ID, PUBLIC_MARKET, USDC } from "../../src/lib/assets";
import { valueLine } from "../../src/lib/candles";
import { readHistory } from "../../src/lib/history";
import { explain } from "../../src/lib/pay";
import { maxAdd, readQuotes, starterSet } from "../../src/lib/quotes";
import { PASSPHRASE } from "../../src/lib/stellar";
import { recipientOf, toCsv } from "../../src/screens/activity";
import { visitorTag } from "../../src/server/limits";

const G = Keypair.random().publicKey();
const EVM = "0x4f2A91cE07b83D5512aA6e90fC71d8B3e6A4c920";
const SOL = "8QvCg8jv2T28tQH1ad5SfAv3Kgfp27nckbpFJTKrUJUQ";

describe("addresses", () => {
  test("tells the networks apart", () => {
    expect(kind(G)).toBe("Stellar");
    expect(kind(EVM.toLowerCase())).toBe("EVM");
    expect(kind(SOL)).toBe("Solana");
  });
  test("refuses broken ones", () => {
    const wrong = G.slice(0, 20) + (G[20] === "A" ? "B" : "A") + G.slice(21);
    for (const bad of ["", "hello", wrong, G.slice(1), "0x123", "0x" + "0".repeat(40), Keypair.random().secret()]) expect(kind(bad)).toBe("");
  });
  test("catches a wrong letter in a mixed case address", () => {
    const good = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
    expect(kind(good)).toBe("EVM");
    expect(kind(good.replace("5aA", "5AA"))).toBe("");
  });
  test("an EVM address needs a network", () => {
    const a = EVM.toLowerCase();
    expect(networkOf(a)).toBe("");
    expect(networkOf(a, "Base")).toBe("Base");
    expect(networkOf(a, "Solana")).toBe("");
    expect(networkOf(G, "Base")).toBe("Stellar");
  });
  test("base58 round trip keeps leading zeros", () => {
    const b = Uint8Array.from([0, 0, 1, 2, 255]);
    expect(base58Decode(base58Encode(b))).toEqual(b);
  });
  test("EVM recipients are left padded to 32 bytes", () => {
    const { recipient, owner } = bridgeRecipient(EVM.toLowerCase());
    expect(owner).toBeNull();
    expect([...recipient.slice(0, 12)]).toEqual(Array(12).fill(0));
    expect(recipient[12]).toBe(0x4f);
  });
  test("a Solana token account is not a wallet", () => {
    const account = base58Encode(solanaTokenAccount(Keypair.random().rawPublicKey()));
    expect(() => bridgeRecipient(account)).toThrow();
  });
});

test("only testnet exists in the code", () => {
  expect(PASSPHRASE).toBe("Test SDF Network ; September 2015");
  const files = (d: string): string[] =>
    readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
  for (const f of files("src").filter((x) => /\.tsx?$/.test(x))) {
    const text = readFileSync(f, "utf8");
    expect(text, f).not.toMatch(/Public Global Stellar Network|Networks\.PUBLIC/);
    expect(text, f).not.toMatch(/\bS[A-Z2-7]{55}\b/);
  }
});

describe("test market", () => {
  const m = { ...PUBLIC_MARKET, maker: G, routeIssuer: G };
  const route = { asset_type: "credit_alphanum12", asset_code: "ROUTE", asset_issuer: G };
  const usdc = { asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: USDC.getIssuer() };
  const bond = (issuer: string) => ({ asset_type: "credit_alphanum12", asset_code: "TESOURO", asset_issuer: issuer });
  const dollars = { selling: usdc, buying: route, amount: "100", price_r: { n: 1, d: 1 } };
  const sale = (issuer: string) => ({ selling: route, buying: bond(issuer), amount: "1", price_r: { n: 4, d: 1 } });
  const stock = { exists: true, xlm: "1", limits: {}, tokens: { ["TESOURO:" + m.issuers.TESOURO]: "4000" } };
  test("reads prices from live offers", () => {
    const q = readQuotes(m, [dollars, sale(m.issuers.TESOURO)], stock);
    expect(q.bonds.TESOURO?.rate).toEqual({ n: 4n, d: 1n });
    expect(q.bonds.USTRY).toBeUndefined();
    expect(maxAdd(q).TESOURO).toBe(5000);
    expect(starterSet(m, q)).toEqual({ TESOURO: 3500 });
  });
  test("ignores a token with the right name from the wrong issuer", () => {
    expect(readQuotes(m, [dollars, sale(G)], stock).bonds).toEqual({});
  });
  test("refuses a dollar leg that is not 1 to 1", () => {
    expect(() => readQuotes(m, [{ ...dollars, price_r: { n: 2, d: 1 } }], stock)).toThrow();
  });
});

describe("history", () => {
  const me = G;
  const other = Keypair.random().publicKey();
  const m = PUBLIC_MARKET;
  const pathPayment = (hash: string, to: string, at: string) => ({
    type: "path_payment_strict_receive", transaction_hash: hash, created_at: at, from: me, to, amount: "1.0600000", source_amount: "4.6",
    asset_code: "USDC", asset_issuer: USDC.getIssuer(), source_asset_code: "TESOURO", source_asset_issuer: m.issuers.TESOURO,
  });
  const b64 = (v: xdr.ScVal) => ({ value: v.toXDR("base64"), type: "" });
  const send = (hash: string, at: string) => ({
    type: "invoke_host_function", transaction_hash: hash, created_at: at,
    parameters: [
      new Address(CONTRACT_ID).toScVal(), nativeToScVal("send", { type: "symbol" }), new Address(me).toScVal(),
      nativeToScVal(10_600_000n, { type: "i128" }), nativeToScVal(600_000n, { type: "i128" }), nativeToScVal(6, { type: "u32" }),
      xdr.ScVal.scvBytes(bridgeRecipient(EVM.toLowerCase()).recipient), xdr.ScVal.scvVoid(),
    ].map(b64),
  });
  test("joins the sale and the send of one payment", () => {
    const [e, ...rest] = readHistory(me, m, [send("b", "2026-12-24T00:00:10Z"), pathPayment("a", me, "2026-12-24T00:00:00Z")]);
    expect(rest).toEqual([]);
    expect(e).toMatchObject({ kind: "pay", network: "Base", hash: "b", saleHash: "a", usd: "1.0000000", sold: [{ code: "TESOURO", amount: "4.6" }] });
    expect(recipientOf(e)).toBe(EVM.toLowerCase());
  });
  test("shows a sale that was never sent", () => {
    expect(readHistory(me, m, [pathPayment("a", me, "2026-12-24T00:00:00Z")])[0].kind).toBe("unsent");
  });
  test("counts a payment on Stellar once, however many bonds it used", () => {
    const rows = [pathPayment("a", other, "2026-12-24T00:00:00Z"), pathPayment("a", other, "2026-12-24T00:00:00Z")];
    expect(readHistory(me, m, rows)).toMatchObject([{ kind: "pay", usd: "2.1200000", to: other }]);
  });
  test("CSV keeps names from running as formulas", () => {
    const rows = readHistory(me, m, [pathPayment("a", other, "2026-12-24T00:00:00Z")]);
    const csv = toCsv(rows, [{ name: '=HYPERLINK("x")', address: other }], []);
    expect(csv.split("\n")[1].startsWith(`"'=HYPERLINK(""x"")"`)).toBe(true);
  });
});

describe("explaining failures", () => {
  const failure = (operations: string[], transaction = "tx_failed") => ({ response: { data: { extras: { result_codes: { transaction, operations } } } } });
  const parts = (["USTRY", "CETES", "GILTS"] as const).map((code) => ({ code, cents: 1, sell: 1n, max: 1n }));
  test("names the bond that stopped the payment", () => {
    const p = explain(failure(["op_success", "op_over_source_max"]), [...parts]);
    expect(p.code).toBe("CETES");
    expect(p.text).toMatch(/price limit/);
  });
  test("wallet refusals and lost connections read differently", () => {
    expect(explain({ message: "User declined access" }).title).toBe("You did not approve it");
    expect(explain(new TypeError("Failed to fetch")).title).toBe("Connection problem");
    expect(explain(failure([], "tx_bad_auth")).title).toBe("Wrong network");
  });
});

test("the chart uses real prices and says so when there are none", () => {
  const candles = { USTRY: [{ day: 10, usd: 1 }, { day: 12, usd: 1.5 }] };
  expect(valueLine(candles, { USTRY: 2 }, 3)).toEqual([2, 2, 3]);
  expect(valueLine(candles, { GILTS: 5 }, 3)).toBeNull();
});

test("a visitor's code changes every day and hides the address", () => {
  const key = Keypair.random().rawSecretKey();
  const a = visitorTag(key, "203.0.113.7", "2026-12-24");
  expect(a.length).toBe(32);
  expect(a.equals(visitorTag(key, "203.0.113.7", "2026-12-24"))).toBe(true);
  expect(a.equals(visitorTag(key, "203.0.113.7", "2026-12-25"))).toBe(false);
  expect(a.equals(visitorTag(key, "203.0.113.8", "2026-12-24"))).toBe(false);
});
