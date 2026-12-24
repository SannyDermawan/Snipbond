import { describe, expect, test } from "vitest";
import {
  bondsFor, centsToUnits, circleToUnits, feeCents, fromUnits, parseCents, rateFromUsd, split, toUnits, usdFromRate, withLimit, worthCents,
} from "../../src/lib/money";
import { planSale } from "../../src/lib/pay";
import type { Holding } from "../../src/lib/quotes";

describe("price direction", () => {
  test("a bond worth $1.0843 needs 0.92225 bonds for one dollar, not 1.0843", () => {
    const sell = bondsFor(centsToUnits(100), rateFromUsd("1.0843"));
    expect(Number(sell) / 1e7).toBeCloseTo(0.92225, 4);
    expect(Number(sell) / 1e7).not.toBeCloseTo(1.0843, 2);
  });
  test("a cheap bond needs many", () => {
    expect(Number(bondsFor(centsToUnits(100), rateFromUsd("0.06019"))) / 1e7).toBeCloseTo(16.61406, 4);
  });
  test("the dollar price survives the round trip", () => {
    for (const p of ["1.084835", "0.060132", "0.228949", "1.430716", "1.150842"])
      expect(usdFromRate(rateFromUsd(p))).toBeCloseTo(Number(p), 6);
  });
  test("fits the 32 bit fraction Stellar offers use", () => {
    const { n, d } = rateFromUsd("1234.567891");
    expect(n < 2n ** 31n && d < 2n ** 31n).toBe(true);
    expect(() => rateFromUsd("0")).toThrow();
  });
});

describe("rounding", () => {
  test("7 decimals on Stellar", () => {
    expect(toUnits("0.0000001")).toBe(1n);
    expect(toUnits("12.5")).toBe(125_000_000n);
    expect(fromUnits(1n)).toBe("0.0000001");
    expect(fromUnits(toUnits("922337203685.4775807"))).toBe("922337203685.4775807");
    for (const bad of ["", "1.", ".5", "-1", "1e5", "0.00000001", "1,5"]) expect(() => toUnits(bad)).toThrow();
  });
  test("6 decimals at Circle", () => {
    expect(circleToUnits(52_427)).toBe(524_270n);
    expect(feeCents(52_427)).toBe(6);
    expect(feeCents(50_000)).toBe(5);
    expect(feeCents(0)).toBe(0);
  });
  test("bonds to sell are rounded up, what a balance is worth is rounded down", () => {
    const r = rateFromUsd("3");
    expect(bondsFor(1n, r)).toBe(1n);
    expect(worthCents(toUnits("0.0033332"), r)).toBe(0);
    expect(worthCents(toUnits("0.0033334"), r)).toBe(1);
  });
  test("a balance can always cover what we say it is worth", () => {
    for (const p of ["1.084835", "0.060132", "0.228949", "1.430716"])
      for (let u = 1n; u < 10n ** 12n; u = u * 7n + 3n) {
        const r = rateFromUsd(p);
        expect(bondsFor(centsToUnits(worthCents(u, r)), r) <= u).toBe(true);
      }
  });
  test("typed amounts", () => {
    expect([parseCents("5"), parseCents("5.1"), parseCents("5.10"), parseCents("0.01")]).toEqual([500, 510, 510, 1]);
    for (const bad of ["", "5.", "5.123", "-5", "abc", "1e3", "5,1"]) expect(parseCents(bad)).toBe(0);
  });
});

test("price limit", () => {
  expect(withLimit(1_000_000n, 0.5)).toBe(1_005_000n);
  expect(withLimit(1_000_000n, 0.1)).toBe(1_001_000n);
  expect(withLimit(1_000_000n, 5)).toBe(1_050_000n);
  expect(withLimit(1n, 0.5)).toBe(2n);
});

describe("split", () => {
  const caps = (...c: number[]) => c.map((cap, i) => ({ code: "ABCDE"[i], cap }));
  const sum = (s: { cents: number }[] | null) => s!.reduce((t, x) => t + x.cents, 0);
  test("one to five bonds always add up to the exact total", () => {
    for (let n = 1; n <= 5; n++)
      for (const total of [1, 2, 3, 99, 100, 101, 500, 2503]) {
        const s = split(total, caps(...Array(n).fill(10_000)));
        expect(sum(s)).toBe(total);
        const shares = s!.map((x) => x.cents);
        expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
      }
  });
  test("leftover cents come from the bond with the highest value", () => {
    expect(split(5, caps(900, 100, 500))).toEqual([{ code: "A", cents: 2 }, { code: "B", cents: 1 }, { code: "C", cents: 2 }]);
  });
  test("a bond that runs short gives everything and the others cover the rest", () => {
    expect(split(500, caps(30, 4, 4000, 2500, 3000))).toEqual([
      { code: "A", cents: 30 }, { code: "B", cents: 4 }, { code: "C", cents: 156 }, { code: "D", cents: 155 }, { code: "E", cents: 155 },
    ]);
  });
  test("a few cents skip bonds that get nothing", () => expect(sum(split(2, caps(50, 60, 70, 80, 90)))).toBe(2));
  test("exactly everything works, one cent more does not", () => {
    expect(sum(split(600, caps(100, 200, 300)))).toBe(600);
    expect(split(601, caps(100, 200, 300))).toBeNull();
  });
  test("empty bonds are skipped", () => {
    expect(split(100, caps(0, 500))).toEqual([{ code: "B", cents: 100 }]);
    expect(split(100, caps(0, 0))).toBeNull();
  });
});

describe("planning a sale", () => {
  const h = (code: Holding["code"], usd: string | null, units: string): Holding => {
    const rate = usd ? rateFromUsd(usd) : null;
    return { code, rate, units: toUnits(units), cents: rate ? worthCents(toUnits(units), rate) : 0 };
  };
  const all = [h("USTRY", "1.0843", "10"), h("CETES", "0.0602", "50"), h("GILTS", null, "10")];
  test("bonds without a buyer are left out", () => {
    expect(planSale(all, 200, [], 0.5)!.map((p) => p.code)).toEqual(["USTRY", "CETES"]);
    expect(planSale(all, 200, ["GILTS"], 0.5)).toBeNull();
  });
  test("each bond has its own ceiling", () => {
    for (const p of planSale(all, 200, [], 0.5)!) {
      expect(p.max).toBe(withLimit(p.sell, 0.5));
      expect(p.max > p.sell).toBe(true);
    }
  });
  test("only the chosen bonds are used", () => expect(planSale(all, 100, ["CETES"], 0.5)!.map((p) => p.code)).toEqual(["CETES"]));
});
