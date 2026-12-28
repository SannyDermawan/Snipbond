import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { Account, Address, Keypair, MuxedAccount, nativeToScVal, StrKey, xdr } from "@stellar/stellar-sdk";
import { describe, expect, test, vi } from "vitest";
import { ask } from "../../src/lib/ask";
import { base58Decode, base58Encode, kind, networkOf } from "../../src/lib/address";
import { bridgeRecipient, solanaTokenAccount } from "../../src/lib/bridge";
import { CODES, CONTRACT_ID, PUBLIC_MARKET, USDC } from "../../src/lib/assets";
import { movesOf, steady } from "../../src/lib/candles";
import { readHistory } from "../../src/lib/history";
import { findContact, networksText, putContact, readContacts, startOn } from "../../src/lib/contacts";
import type { Entry } from "../../src/lib/history";
import { explain, openingCents, type Part, partsOf, planBest, planSale, settle, xlmFor } from "../../src/lib/pay";
import { rateFromUsd, toUnits } from "../../src/lib/money";
import { cheapest, fairPrice, TOO_MUCH, trialOf } from "../../src/lib/realmarket";
import { addsOn, type Holding, freeMix, maxAdd, readQuotes, starterSet } from "../../src/lib/quotes";
import { HorizonError, PASSPHRASE, read } from "../../src/lib/horizon";
import { readAddress, readMemo } from "../../src/lib/qr";
import { readValue } from "../../src/lib/scval";
import { accountInside, contractId, isAccountId } from "../../src/lib/strkey";
import { recipientOf, toCsv } from "../../src/screens/activity";
import { pressKey } from "../../src/screens/keypad";
import { visitorTag } from "../../src/server/limits";

const G = Keypair.random().publicKey();
const EVM = "0x4f2A91cE07b83D5512aA6e90fC71d8B3e6A4c920";
const SOL = "8QvCg8jv2T28tQH1ad5SfAv3Kgfp27nckbpFJTKrUJUQ";

describe("QR codes", () => {
  test("an address alone fills in the address", () => {
    expect(readAddress(` ${G}\n`)).toEqual({ to: G });
    expect(readAddress(EVM.toLowerCase())).toEqual({ to: EVM.toLowerCase() });
    expect(readAddress(SOL)).toEqual({ to: SOL });
    expect(readAddress(`solana:${SOL}?amount=1`)).toEqual({ to: SOL });
    const m = new MuxedAccount(new Account(G, "0"), "7").accountId();
    expect(readAddress(m)).toEqual({ to: m });
  });
  test("Stellar's payment link brings the memo, and an amount only in dollars", () => {
    const link = (more: string) => readAddress(`web+stellar:pay?destination=${G}${more}`);
    expect(link("&amount=12.5&asset_code=USDC&memo=order%2042&memo_type=MEMO_TEXT")).toEqual({ to: G, cents: 1250, memo: "order 42" });
    expect(link("&memo=1234567&memo_type=MEMO_ID")).toEqual({ to: G, memo: "1234567" });
    // Without an asset the amount is in XLM, and other kinds of memo are not text.
    expect(link("&amount=12.5&memo=AAAA&memo_type=MEMO_HASH")).toEqual({ to: G });
  });
  test("an EVM link picks the network, and never takes a token for a person", () => {
    const a = EVM.toLowerCase();
    expect(readAddress(`ethereum:${a}@8453`)).toEqual({ to: a, network: "Base" });
    expect(readAddress(`ethereum:${a}@84532?value=1`)).toEqual({ to: a, network: "Base" });
    expect(readAddress(`ethereum:${a}@10`)).toEqual({ to: a });
    const token = "0x036cbd53842c5426634e7929541ec2318f3dcf7e";
    expect(readAddress(`ethereum:${token}@137/transfer?address=${a}&uint256=5e6`)).toEqual({ to: a, network: "Polygon" });
    expect(readAddress(`ethereum:${token}@137/approve?address=${a}`)).toBeNull();
  });
  test("anything else is refused", () => {
    for (const x of ["", "hello", "https://example.com/" + G, G.slice(0, -1), "bitcoin:bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq", `web+stellar:tx?xdr=AAAA`, "web+stellar:pay?destination=GABC"])
      expect(readAddress(x), x).toBeNull();
  });
  test("a memo code is a memo, not an address or a link", () => {
    expect(readMemo(" 101523478 ")).toBe("101523478");
    expect(readMemo(`web+stellar:pay?destination=${G}&memo=abc`)).toBe("abc");
    for (const x of ["", G, EVM.toLowerCase(), "https://example.com", `web+stellar:pay?destination=${G}`]) expect(readMemo(x), x).toBeNull();
  });
});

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
  const usdc = { asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: USDC.issuer };
  const bond = (issuer: string) => ({ asset_type: "credit_alphanum12", asset_code: "TESOURO", asset_issuer: issuer });
  const dollars = { selling: usdc, buying: route, amount: "100", price_r: { n: 1, d: 1 } };
  const sale = (issuer: string) => ({ selling: route, buying: bond(issuer), amount: "1", price_r: { n: 4, d: 1 } });
  const stock = { exists: true, xlm: "1", limits: {}, tokens: { ["TESOURO:" + m.issuers.TESOURO]: "4000" } };
  test("reads prices from live offers", () => {
    const q = readQuotes(m, [dollars, sale(m.issuers.TESOURO)], stock);
    expect(q.bonds.TESOURO?.rate).toEqual({ n: 4n, d: 1n });
    expect(q.bonds.USTRY).toBeUndefined();
    expect(maxAdd(q).TESOURO).toBe(1000);
    expect(freeMix(q)).toEqual({ TESOURO: 1000 });
  });
  test("never offers more than the stock", () => {
    const left = (n: string) => readQuotes(m, [dollars, sale(m.issuers.TESOURO)], { ...stock, tokens: { ["TESOURO:" + m.issuers.TESOURO]: n } });
    expect(maxAdd(left("12")).TESOURO).toBe(300);
    expect(freeMix(left("12"))).toEqual({ TESOURO: 300 });
    expect(freeMix(left("0"))).toEqual({});
    // What is short is named, and the rest still arrives.
    expect(starterSet(left("12"))).toEqual({ give: { TESOURO: 300 }, short: ["USTRY", "CETES", "TESOURO", "GILTS", "USDY"] });
    expect(starterSet(left("4000")).short).not.toContain("TESOURO");
  });
  test("the starter set is $35.50 and the mix is $30", () => {
    const all = Object.fromEntries(CODES.map((c) => [c, { rate: { n: 1n, d: 1n }, stock: 10n ** 12n }]));
    const sum = (x: object) => Object.values(x).reduce((a, b) => a + b, 0);
    const q = { bonds: all } as unknown as Parameters<typeof freeMix>[0];
    expect(sum(starterSet(q).give)).toBe(3550);
    expect(sum(freeMix(q))).toBe(3000);
  });
  test("counts what an account added today, without the set it started with", () => {
    const at = (d: string) => ({ created_at: d + "T10:00:00Z" });
    expect(addsOn("2026-12-27", [at("2026-12-27")])).toBe(0);
    expect(addsOn("2026-12-27", [at("2026-12-27"), at("2026-12-27")])).toBe(1);
    expect(addsOn("2026-12-28", [at("2026-12-27"), at("2026-12-27")])).toBe(0);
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
    asset_code: "USDC", asset_issuer: USDC.issuer, source_asset_code: "TESOURO", source_asset_issuer: m.issuers.TESOURO,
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
  test("reads a payment that sold and sent in one transaction", () => {
    const one = send("b", "2026-12-24T00:00:10Z");
    const change = (code: "USTRY" | "USDC", from: string, to: string, amount: string) => ({
      type: "transfer", from, to, amount, asset_code: code, asset_issuer: code === "USDC" ? USDC.issuer : m.issuers[code],
    });
    const row = {
      ...one,
      parameters: [one.parameters[0], b64(nativeToScVal("sell_and_send", { type: "symbol" })), one.parameters[2], b64(xdr.ScVal.scvVec([])), ...one.parameters.slice(3)],
      asset_balance_changes: [change("USTRY", me, other, "0.8"), change("USTRY", other, me, "0.1"), change("USDC", me, other, "0.0600000")],
    };
    // A sale from before that was never sent is not part of it.
    const [e, left] = readHistory(me, m, [row, pathPayment("a", me, "2026-12-24T00:00:00Z")]);
    expect(e).toMatchObject({ kind: "pay", network: "Base", usd: "1.0000000", sold: [{ code: "USTRY", amount: "0.7000000" }, { code: "USDC", amount: "0.0600000" }] });
    expect(e.saleHash).toBeUndefined();
    expect(left.kind).toBe("unsent");
  });
  test("shows a sale that was never sent", () => {
    expect(readHistory(me, m, [pathPayment("a", me, "2026-12-24T00:00:00Z")])[0].kind).toBe("unsent");
  });
  test("counts a payment on Stellar once, however many bonds it used", () => {
    const rows = [pathPayment("a", other, "2026-12-24T00:00:00Z"), pathPayment("a", other, "2026-12-24T00:00:00Z")];
    expect(readHistory(me, m, rows)).toMatchObject([{ kind: "pay", usd: "2.1200000", to: other }]);
  });
  test("keeps the full address when it carries a number", () => {
    const rows = [{ ...pathPayment("a", other, "2026-12-24T00:00:00Z"), to_muxed: "MFULL" }];
    expect(readHistory(me, m, rows)).toMatchObject([{ kind: "pay", to: "MFULL" }]);
  });
  test("CSV keeps names from running as formulas", () => {
    const rows = readHistory(me, m, [pathPayment("a", other, "2026-12-24T00:00:00Z")]);
    const csv = toCsv(rows, [{ name: '=HYPERLINK("x")', address: other }], []);
    expect(csv.split("\n")[1].startsWith(`"'=HYPERLINK(""x"")"`)).toBe(true);
  });
});

describe("explaining failures", () => {
  const failure = (operations: string[], transaction = "tx_failed") => new HorizonError(400, { transaction, operations });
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

describe("the price chart", () => {
  const days = (...usd: number[]) => usd.map((u, i) => ({ day: 100 + i, usd: u }));
  test("one bond shows its price, and the money made on what is held", () => {
    const m = movesOf({ TESOURO: days(1, 1.1, 1.25) }, [{ code: "TESOURO", cents: 2500 }], 7)!;
    expect(m.points.at(-1)!.value).toBeCloseTo(1.25);
    expect(m.percent).toBeCloseTo(25);
    expect(m.dollars).toBeCloseTo(5);
  });
  test("several bonds add up to what today's amounts were worth", () => {
    const m = movesOf(
      { TESOURO: days(1, 1.25), USDY: days(1, 1) },
      [
        { code: "TESOURO", cents: 2500 },
        { code: "USDY", cents: 1000 },
        { code: "GILTS", cents: 900 },
      ],
      7,
    )!;
    expect(m.points[0].value).toBeCloseTo(30);
    expect(m.points.at(-1)!.value).toBeCloseTo(35);
    expect(m.dollars).toBeCloseTo(5);
  });
  test("says nothing when there are no prices", () => {
    expect(movesOf({}, [{ code: "GILTS", cents: 500 }], 30)).toBeNull();
  });
  test("one odd trade does not bend the line", () => {
    expect(steady(days(1, 1.01, 1, 0.5, 1, 1.02, 1)).some((p) => p.usd < 0.9)).toBe(false);
  });
});

describe("the savings that earn least pay first", () => {
  const h = ([["TESOURO", 2500], ["GILTS", 700], ["USDY", 4500], ["USDC", 100]] as const).map(([code, cents]) => ({
    code, cents, units: toUnits("1000000"), rate: rateFromUsd("1"),
  })) as Holding[];
  const plan = (cents: number, chosen: ("TESOURO" | "GILTS" | "USDY" | "USDC")[] = []) =>
    planBest(h, cents, chosen, 0.5)?.map((p) => [p.code, p.cents]);
  test("one bond when it is enough, the next lowest when it is not", () => {
    expect(plan(500)).toEqual([["GILTS", 500]]);
    expect(plan(1000)).toEqual([["GILTS", 700], ["USDY", 300]]);
    expect(plan(7700)).toEqual([["GILTS", 700], ["USDY", 4500], ["TESOURO", 2500]]);
    expect(plan(7701)).toBeUndefined();
  });
  test("only what is ticked, and dollars before any bond", () => {
    expect(plan(500, ["TESOURO", "USDY"])).toEqual([["USDY", 500]]);
    expect(plan(500, ["GILTS", "USDC"])).toEqual([["USDC", 100], ["GILTS", 400]]);
  });
});

describe("amounts someone sets for each bond", () => {
  test("the rest goes to the empty bond first", () => {
    const m = settle(500, [
      { code: "TESOURO", cents: 300, cap: 2440 },
      { code: "USDY", cents: 0, cap: 4439 },
    ])!;
    expect([...m]).toEqual([
      ["TESOURO", 300],
      ["USDY", 200],
    ]);
  });
  test("too much comes off, and never goes past what a bond holds", () => {
    expect([...settle(400, [{ code: "TESOURO", cents: 300, cap: 2440 }, { code: "USDY", cents: 200, cap: 4439 }])!.values()]).toEqual([300, 100]);
    expect(settle(9000, [{ code: "GILTS", cents: 100, cap: 639 }])).toBeNull();
  });
  test("each bond sells for exactly its own amount", () => {
    const rate = rateFromUsd("0.25");
    const h = [{ code: "TESOURO", cents: 1000, units: toUnits("40"), rate }] as Holding[];
    const [p] = partsOf(h, [{ code: "TESOURO", cents: 300 }, { code: "USDY", cents: 0 }], 0.5);
    expect(p.cents).toBe(300);
    expect(p.max > p.sell).toBe(true);
  });
});

test("the large keys behave like a selected field", () => {
  const type = (keys: string, from = "5.00") =>
    keys.split(" ").reduce((v, k, i) => pressKey(v, k, i === 0), from);
  expect(type("1 2")).toBe("12");
  expect(type("1 2 . 5 0 9")).toBe("12.50");
  expect(type(". 5")).toBe("0.5");
  expect(type("0 7")).toBe("7");
  expect(type("del")).toBe("");
  expect(type("1 2 del del del")).toBe("");
});

test("a visitor's code changes every day and hides the address", () => {
  const key = Keypair.random().rawSecretKey();
  const a = visitorTag(key, "203.0.113.7", "2026-12-24");
  expect(a.length).toBe(32);
  expect(a.equals(visitorTag(key, "203.0.113.7", "2026-12-24"))).toBe(true);
  expect(a.equals(visitorTag(key, "203.0.113.7", "2026-12-25"))).toBe(false);
  expect(a.equals(visitorTag(key, "203.0.113.8", "2026-12-24"))).toBe(false);
});

describe("the small readers agree with the Stellar library", () => {
  test("account addresses", () => {
    for (let i = 0; i < 50; i++) {
      const g = Keypair.random().publicKey();
      expect(isAccountId(g)).toBe(true);
      const at = 1 + (i % 54);
      const broken = g.slice(0, at) + (g[at] === "A" ? "B" : "A") + g.slice(at + 1);
      expect(isAccountId(broken)).toBe(StrKey.isValidEd25519PublicKey(broken));
    }
    const raw = Keypair.random().rawPublicKey();
    expect(contractId(raw)).toBe(StrKey.encodeContract(raw as never));
  });
  test("addresses that carry a number", () => {
    for (const id of ["0", "7", "12345", "18446744073709551615"]) {
      const g = Keypair.random().publicKey();
      const m = StrKey.encodeMed25519PublicKey(Buffer.concat([Buffer.from(StrKey.decodeEd25519PublicKey(g)), Buffer.from(BigInt(id).toString(16).padStart(16, "0"), "hex")]) as never);
      expect(MuxedAccount.fromAddress(m, "0").baseAccount().accountId()).toBe(g);
      expect(accountInside(m)).toBe(g);
      expect(kind(m)).toBe("Stellar");
      const broken = m.slice(0, 30) + (m[30] === "A" ? "B" : "A") + m.slice(31);
      for (const bad of [broken, m.slice(0, -1), g]) expect(accountInside(bad)).toBeNull();
      expect(kind(broken)).toBe("");
    }
  });
  test("contract values", () => {
    const read = (v: xdr.ScVal) => readValue(v.toXDR("base64"));
    expect(read(new Address(G).toScVal())).toBe(G);
    expect(read(new Address(CONTRACT_ID).toScVal())).toBe(CONTRACT_ID);
    for (const n of [0n, 1n, 10_600_000n, 2n ** 64n + 5n, -7n]) expect(read(nativeToScVal(n, { type: "i128" }))).toBe(n);
    expect(read(nativeToScVal(27, { type: "u32" }))).toBe(27);
    expect(read(nativeToScVal("send", { type: "symbol" }))).toBe("send");
    expect(read(xdr.ScVal.scvVoid())).toBeNull();
    expect(read(nativeToScVal(true))).toBeUndefined();
  });
});

describe("people who cannot receive USDC yet", () => {
  const offer = rateFromUsd("0.115186");
  // The offer sells XLM at its dollar price, so XLM for one dollar is that turned over.
  const xlm = { n: offer.n, d: offer.d };
  test("XLM is worth what the bonds are sold for, never more", () => {
    for (const cents of [12, 100, 101, 500, 99_999]) {
      const got = Number(xlmFor(cents, xlm)) / 1e7;
      expect(got * 0.115186).toBeLessThanOrEqual(cents / 100);
      expect(got * 0.115186).toBeCloseTo(cents / 100, 5);
    }
  });
  test("the smallest opening payment always holds 1 XLM, however it is split", () => {
    for (const usd of ["0.115186", "0.09", "0.41", "1.7"]) {
      const o = rateFromUsd(usd);
      const least = openingCents(o);
      const parts = Array.from({ length: 5 }, (_, i) => Math.floor(least / 5) + (i < least % 5 ? 1 : 0));
      expect(parts.reduce((t, c) => t + xlmFor(c, o), 0n)).toBeGreaterThanOrEqual(toUnits("1"));
      expect(least).toBeLessThanOrEqual(Math.ceil(Number(usd) * 100) + 1);
    }
  });
});

describe("dollars already in the wallet", () => {
  const holding = (code: Holding["code"], cents: number): Holding => ({
    code, cents, units: BigInt(cents) * 100_000n, rate: { n: 1n, d: 1n },
  });
  const codes = (p: Part[] | null) => p?.map((x) => x.code);
  test("bonds pay first, dollars only when picked or alone", () => {
    const both = [holding("USTRY", 500), holding("USDC", 500)];
    expect(codes(planSale(both, 300, [], 0.5))).toEqual(["USTRY"]);
    expect(codes(planSale(both, 300, ["USDC"], 0.5))).toEqual(["USDC"]);
    expect(codes(planSale([holding("USTRY", 0), holding("USDC", 500)], 300, [], 0.5))).toEqual(["USDC"]);
    expect(planSale(both, 600, [], 0.5)).toBeNull();
  });
  test("a dollar has no price limit", () => {
    const [p] = planSale([holding("USDC", 500)], 300, [], 5)!;
    expect(p.max).toBe(p.sell);
  });
});

describe("history of the other ways to pay", () => {
  const m = PUBLIC_MARKET;
  const to = Keypair.random().publicKey();
  const base = { transaction_hash: "h", created_at: "2026-12-24T00:00:00Z" };
  const sale = { ...base, type: "path_payment_strict_receive", from: G, source_asset_code: "TESOURO", source_asset_issuer: m.issuers.TESOURO, source_amount: "4.4" };
  test("a payment that opened a wallet says XLM, for both sides", () => {
    const rows = [
      { ...sale, to: G, asset_type: "native", amount: "8.68" },
      { ...base, type: "create_account", funder: G, account: to, starting_balance: "8.6800000" },
    ];
    const [sent] = readHistory(G, m, rows);
    expect(sent).toMatchObject({ kind: "pay", to, opened: true, xlm: "8.6800000" });
    expect(sent.usd).toBeUndefined();
    expect(readHistory(to, m, rows)[0]).toMatchObject({ kind: "receive", from: G, xlm: "8.6800000" });
  });
  test("opening an empty test account is not activity", () => {
    expect(readHistory(to, m, [{ ...base, type: "create_account", funder: m.maker, account: to, starting_balance: "40" }])).toEqual([]);
  });
  test("USDC kept for someone is a payment, not a sale left behind", () => {
    const usdc = `USDC:${USDC.issuer}`;
    const rows = [
      { ...sale, to: G, asset_code: "USDC", asset_issuer: USDC.issuer, amount: "1.0000000" },
      { ...base, id: "9", type: "create_claimable_balance", source_account: G, asset: usdc, amount: "1.0000000", claimants: [{ destination: to }, { destination: G }] },
    ];
    expect(readHistory(G, m, rows)).toMatchObject([{ kind: "pay", to, usd: "1.0000000", heldBy: "9", sold: [{ code: "TESOURO" }] }]);
  });
});

describe("contacts", () => {
  const EVM_A = "0x5FBdef06AD1A0Dc828e4CA88c7618F3BCD76cb81".toLowerCase();
  const STELLAR = "GCPBEK7OL5BN4URW6YVYDUYJ2I32QYF3Y6D2JCTMYPGORLFPOQO4WKGN";
  test("saved before a contact could have several networks", () => {
    const old = [
      { name: "Jo", address: EVM_A, network: "Base" },
      { name: "Maya", address: STELLAR },
      { name: "Jo", address: EVM_A, network: "Arbitrum" },
    ];
    const now = readContacts(old);
    expect(now).toEqual([
      { name: "Jo", address: EVM_A, networks: ["Base", "Arbitrum"] },
      { name: "Maya", address: STELLAR },
    ]);
    expect(readContacts(now)).toEqual(now);
    expect(now.map(networksText)).toEqual(["Base and Arbitrum", "Stellar"]);
  });
  test("one address is one contact, whatever its capitals", () => {
    const first = readContacts([{ name: "Jo", address: EVM_A, network: "Base" }]);
    const upper = "0x" + EVM_A.slice(2).toUpperCase();
    const next = putContact(first, { name: "Joko", address: upper, networks: ["Polygon"] });
    expect(next).toEqual([{ name: "Joko", address: upper, networks: ["Polygon"] }]);
    expect(findContact(next, EVM_A, "Ethereum")?.name).toBe("Joko");
    expect(findContact(next, STELLAR)).toBeUndefined();
  });
  test("starts on the network of the last payment, if it is still one of theirs", () => {
    const [jo] = readContacts([{ name: "Jo", address: EVM_A, networks: ["Base", "Polygon"] }]);
    const paid = (network: string) => ({ kind: "pay", network }) as unknown as Entry;
    const to = () => EVM_A;
    expect(startOn(jo, [paid("Polygon"), paid("Base")], to)).toBe("Polygon");
    expect(startOn(jo, [paid("Avalanche")], to)).toBe("Base");
    expect(startOn(undefined, [], to)).toBe("");
  });
});

describe("the real market, read only", () => {
  const book = { bids: [{ price: "1.08" }], asks: [{ price: "1.10" }] };
  test("takes the route that sells the least", () => {
    expect(cheapest([{ source_amount: "4.7" }, { source_amount: "4.6" }])).toBe(4.6);
    expect(cheapest([])).toBeNull();
  });
  test("counts what is lost against the middle price", () => {
    expect(trialOf(20, 20 / 1.08, fairPrice(book, 5)).lost).toBeCloseTo(0.0092, 3);
    expect(trialOf(20, null, 1).lost).toBeNull();
  });
  test("a buyer who pays next to nothing is not a fair price", () => {
    // What mainnet showed for GILTS on 27 December 2026: one tiny offer, and 330 bonds asked for $2.
    const gilts = { bids: [{ price: "0.0000187" }], asks: [] };
    const t = trialOf(2, 329.84749, fairPrice(gilts, 1.430716));
    expect(t.worth).toBeCloseTo(471.92, 1);
    expect(t.lost).toBeGreaterThan(TOO_MUCH);
    expect(fairPrice({ bids: gilts.bids, asks: [{ price: "1.44" }] }, 1.43)).toBe(1.43);
  });
  test("nothing that signs or sends can reach it", () => {
    const text = readFileSync("src/lib/realmarket.ts", "utf8") + readFileSync("src/lib/candles.ts", "utf8");
    expect(text).not.toMatch(/POST|submit|sign\(|stellar-sdk/);
  });
});

describe("asking again when a request gets lost", () => {
  /** Answers one after the other; an Error means the request never arrived. */
  const answers = (...all: (number | Error)[]) => {
    const f = vi.fn(async () => {
      const next = all.shift()!;
      if (next instanceof Error) throw next;
      return new Response("{}", { status: next });
    });
    vi.stubGlobal("fetch", f);
    return f;
  };
  const quick = [1, 1];

  test("a lost, busy or broken answer is asked for again", async () => {
    const f = answers(new TypeError("Failed to fetch"), 429, 200);
    expect((await ask("https://x.test", undefined, quick)).status).toBe(200);
    expect(f).toHaveBeenCalledTimes(3);
  });
  test("a clear answer is not asked for twice", async () => {
    const f = answers(404);
    expect((await ask("https://x.test", undefined, quick)).status).toBe(404);
    expect(f).toHaveBeenCalledTimes(1);
  });
  test("it gives up in the end", async () => {
    const f = answers(new TypeError("a"), new TypeError("b"), new TypeError("c"));
    await expect(ask("https://x.test", undefined, quick)).rejects.toThrow("c");
    expect(f).toHaveBeenCalledTimes(3);
  });
  test("a payment is sent once, whatever comes back", async () => {
    const f = answers(503, 200);
    await expect(read("/transactions", { method: "POST" })).rejects.toThrow("network 503");
    expect(f).toHaveBeenCalledTimes(1);
  });
});
