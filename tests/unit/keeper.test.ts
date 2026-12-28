import { describe, expect, test } from "vitest";
import prices from "../../src/config/prices.json";
import { assetOf, type Code, POOLED, PUBLIC_MARKET as m, USDC } from "../../src/lib/assets";
import { STARTER } from "../../src/lib/quotes";
import { bondsFor, decide, type Plan, readTrade, RULES, type Seen, type Trade } from "../../src/server/keeper";

const price = (c: Code) => Number(prices.bonds[c].usd);
const people = (c: Code, n: number) => (STARTER[c] / 100 / price(c)) * n;
/** A pool worth `deep` dollars on each side, at `times` our price. */
const pool = (c: Code, times: number, deep = 1500) => ({ usdc: deep, bonds: deep / (price(c) * times) });
const seen = (c: Code, more: Partial<Seen> = {}): Seen => ({
  code: c, price: price(c), stock: people(c, 200), pool: pool(c, 1.05), free: 50_000, past: [], now: 1e12, ...more,
});
const HOUR = 3_600_000;
/** What a pool looks like after a plan went through. */
function after(p: { usdc: number; bonds: number }, plan: Plan) {
  if (plan.way === "sell") return { usdc: p.usdc - plan.usd, bonds: p.bonds + plan.bonds };
  return plan.way ? { usdc: p.usdc + plan.usd, bonds: p.bonds - plan.bonds } : p;
}
const past = (way: Trade["way"], hoursAgo: number[], more: Partial<Trade> = {}): Trade[] =>
  hoursAgo.map((h) => ({ code: "CETES", way, usd: 300, at: 1e12 - h * HOUR, ...more }));

describe("the keeper of the test market", () => {
  test("leaves a price alone that is close enough", () => {
    for (const times of [1.0, 1.05, 1.1]) expect(decide(seen("CETES", { pool: pool("CETES", times) })).way).toBeUndefined();
  });
  test("puts a price back to the middle, from both sides", () => {
    for (const code of POOLED as Code[])
      for (const times of [0.8, 1.4]) {
        const s = seen(code, { pool: pool(code, times) });
        const plan = decide(s);
        expect(plan).toMatchObject({ way: times < 1 ? "buy" : "sell"});
        const p = after(s.pool!, plan);
        expect(p.usdc / p.bonds / price(code)).toBeCloseTo(RULES.middle, 1);
      }
  });
  test("never trades more than a run or a day allows", () => {
    const low = seen("CETES", { pool: pool("CETES", 0.2, 9000) });
    expect(decide(low)).toMatchObject({ way: "buy", usd: RULES.perRun });
    expect(decide({ ...low, past: past("buy", [4], { usd: 800 }) }).usd).toBeCloseTo(200);
    expect(decide({ ...low, past: past("buy", [4], { usd: 1000 }) }).way).toBeUndefined();
    // Yesterday's trades and other bonds do not count.
    expect(decide({ ...low, past: past("buy", [25], { usd: 1000 }) }).usd).toBe(RULES.perRun);
    expect(decide({ ...low, past: past("buy", [4], { usd: 1000, code: "USTRY" }) }).usd).toBe(RULES.perRun);
    const high = decide(seen("CETES", { pool: pool("CETES", 5, 9000), stock: 1e9 }));
    expect(high.way).toBe("sell");
    expect(high.usd).toBeLessThanOrEqual(RULES.perRun + 0.01);
  });
  test("does not chase a price that someone keeps pushing", () => {
    const low = seen("CETES", { pool: pool("CETES", 0.5) });
    expect(decide({ ...low, past: past("buy", [6, 12, 18]) }).why).toMatch(/keeps pushing/);
    expect(decide({ ...low, past: past("buy", [6, 12, 25]) }).way).toBe("buy");
    expect(decide({ ...low, past: past("buy", [3], { usd: 100 }) }).why).toMatch(/right after a fix/);
    expect(decide({ ...low, past: past("buy", [6], { usd: 100 }) }).way).toBe("buy");
  });
  test("refills a bond when fewer than 10 new accounts could start", () => {
    for (const code of POOLED as Code[]) {
      // Also when the pool is dear: having stock matters more.
      const s = seen(code, { stock: people(code, 9), pool: pool(code, 1.8) });
      const plan = decide(s);
      expect(plan.way).toBe("refill");
      expect(s.stock + plan.bonds).toBeCloseTo(people(code, RULES.refillTo), 4);
      expect(decide({ ...s, stock: people(code, 10.1) }).way).not.toBe("refill");
      expect(decide({ ...s, pool: pool(code, 9) }).way).toBeUndefined();
    }
    expect(decide(seen("GILTS", { pool: undefined, stock: people("GILTS", 9) })).way).toBe("refill");
    expect(decide(seen("GILTS", { pool: undefined, stock: people("GILTS", 11) })).way).toBeUndefined();
  });
  test("keeps its test dollars and its bonds, however long the price falls or rises", () => {
    for (const pushed of [0.1, 8]) {
      let [free, stock, trades] = [13_000, people("CETES", 120), [] as Trade[]];
      for (let run = 0; run < 8 * 90; run++) {
        const now = 1e12 + run * 3 * HOUR;
        // Someone pushes the price away again before every single run.
        const s = seen("CETES", { pool: pool("CETES", pushed), free, stock, past: trades, now });
        const plan = decide(s);
        if (!plan.way) continue;
        if (plan.way === "sell") [free, stock] = [free + plan.usd, stock - plan.bonds];
        else [free, stock] = [free - plan.usd, stock + plan.bonds];
        trades = [...trades, { code: "CETES", way: plan.way === "sell" ? "sell" : "buy", usd: plan.usd, at: now }];
      }
      expect(trades.length).toBeGreaterThan(3);
      expect(free).toBeGreaterThanOrEqual(RULES.dollars - 1);
      expect(stock).toBeGreaterThanOrEqual(people("CETES", RULES.keep) - 1e-6);
    }
  });
  test("counts what the pool really gives", () => {
    const p = pool("USTRY", 1);
    const got = bondsFor(p, 100);
    expect(((p.usdc + 99.7) * (p.bonds - got)) / (p.usdc * p.bonds)).toBeCloseTo(1, 9);
  });
  test("reads its own trades back from the ledger, and nobody else's", () => {
    const side = (t: { code: string; issuer: string }) => ({ asset_code: t.code, asset_issuer: t.issuer });
    const swap = (from: string, to: string) => ({
      type: "invoke_host_function", created_at: "2026-12-28T09:06:49Z", paging_token: "1", source_account: m.maker,
      asset_balance_changes: [
        { ...side(USDC), from, to, amount: "826.0" },
        { ...side(assetOf(m, "CETES")), from: to, to: from, amount: "26972.5" },
      ],
    });
    const at = Date.parse("2026-12-28T09:06:49Z");
    expect(readTrade(m, swap(m.maker, "C1"))).toEqual({ code: "CETES", way: "buy", usd: 826, at });
    expect(readTrade(m, swap("C1", m.maker))).toMatchObject({ way: "sell" });
    expect(readTrade(m, { ...swap(m.maker, "C1"), source_account: "GSOMEONE" })).toBeNull();
    const offer = {
      type: "path_payment_strict_receive", created_at: "2026-12-28T09:02:00Z", paging_token: "2", source_account: m.maker,
      from: m.maker, to: m.maker, ...side(assetOf(m, "GILTS")), amount: "6.7", source_amount: "10", source_asset_type: "native",
    };
    expect(readTrade(m, offer)?.usd).toBeCloseTo(10 * Number(prices.xlm.usd));
    // A gift to a new account is not a trade.
    expect(readTrade(m, { ...offer, type: "payment", to: "GNEW" })).toBeNull();
  });
});
