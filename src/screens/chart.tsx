"use client";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { type Code, CODES } from "@/lib/assets";
import { type Moves, movesOf } from "@/lib/candles";
import type { Holding } from "@/lib/quotes";
import { useApp } from "./app-state";
import { BOND_TEXT, cents, usd } from "./format";
import { Flag } from "./parts";

const PERIODS = [
  ["1 week", 7],
  ["1 month", 30],
  ["3 months", 90],
  ["1 year", 365],
] as const;
const day = (d: number, year = false) =>
  new Date(d * 86_400_000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...(year && { year: "numeric" }),
  });

/** Touch, move or use the arrow keys to read the price on any day. */
function Curve({ moves, show, label }: { moves: Moves; show: (v: number) => string; label: string }) {
  const { points } = moves;
  const [at, setAt] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setAt(null), [points.length, label]);
  const last = points.length - 1;
  const values = points.map((p) => p.value);
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  // In hundredths of the box, with some air above and below the line.
  const x = (i: number) => (i / last) * 100;
  const y = (v: number) => 8 + ((hi - v) / (hi - lo || 1)) * 80;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(p.value).toFixed(2)}`).join("");
  const i = at ?? last;
  const p = points[i];
  const long = last > 300;
  const read = (e: PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    setAt(Math.max(0, Math.min(last, Math.round(((e.clientX - b.left) / b.width) * last))));
  };
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(last, to)));
  };
  return (
    <div className="curve">
      <div
        ref={box}
        className="plot"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={i}
        aria-valuetext={`${day(p.day, long)}, ${show(p.value)}`}
        onPointerDown={read}
        onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && read(e)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
        onKeyDown={keys}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="grid" d={`M0 ${y(hi)}H100M0 ${(y(hi) + y(lo)) / 2}H100M0 ${y(lo)}H100`} />
          <path className="area" d={`${line}L100 100L0 100z`} />
          <path className="line" d={line} />
        </svg>
        {at !== null && <i className="rule" style={{ left: x(i) + "%" }} />}
        <i className="dot" style={{ left: x(i) + "%", top: y(p.value) + "%" }} />
        {at !== null && (
          <span className="tip" style={{ left: `clamp(66px, ${x(i)}%, 100% - 66px)` }}>
            {day(p.day)} <b>{show(p.value)}</b>
          </span>
        )}
      </div>
      <div className="scale" aria-hidden="true">
        <span style={{ top: y(hi) + "%" }}>{show(hi)}</span>
        {hi !== lo && <span style={{ top: y(lo) + "%" }}>{show(lo)}</span>}
      </div>
      <div className="ends" aria-hidden="true">
        <span>{day(points[0].day, long)}</span>
        <span>{day(points[last].day, long)}</span>
      </div>
    </div>
  );
}

const SHORT: Record<Code, string> = { USTRY: "US", CETES: "Mexico", TESOURO: "Brazil", GILTS: "UK", USDY: "Ondo" };

/** What happened to the bonds someone holds, together or one by one, in percent and in dollars. */
export function Doing({ holdings }: { holdings: Holding[] }) {
  const { bond, setBond, candles, loadCandles } = useApp();
  const [days, setDays] = useState(30);
  useEffect(loadCandles, []);
  const held = holdings.filter((h) => h.cents && h.code !== "USDC") as (Holding & { code: Code })[];
  // A bond can be looked at without owning it.
  const code = bond === "ALL" || bond === "USDC" ? null : bond;
  const tabs = CODES.filter((c) => c === code || held.some((h) => h.code === c));
  const mine = held.find((h) => h.code === code);
  const history = candles?.candles;
  const moves = history && movesOf(history, code ? [{ code, cents: mine?.cents || 1 }] : held, days);
  const missing = history ? held.filter((h) => !history[h.code]?.length) : [];
  const period = PERIODS.find(([, d]) => d === days)![0];
  const up = !!moves && moves.percent >= 0;
  return (
    <section className={"card doing c-" + (code ?? "ALL")}>
      <h2>How your bonds are doing</h2>
      <div className="tabs" role="group" aria-label="Which bonds">
        <button aria-pressed={!code} onClick={() => setBond("ALL")}>
          All
        </button>
        {tabs.map((c) => (
          <button key={c} aria-pressed={c === code} onClick={() => setBond(c)}>
            <Flag code={c} />
            {SHORT[c]}
          </button>
        ))}
      </div>
      {!history ? (
        <div className="nothing" role="status">
          <p>Loading the price history…</p>
        </div>
      ) : moves ? (
        <>
          <p className="result">
            <strong className={up ? "up" : "down"}>
              {up ? "+" : "-"}
              {Math.abs(moves.percent).toFixed(1)}%
            </strong>
            {(!code || mine) && (
              <b>
                {(moves.dollars < 0 ? "" : "+") + usd(moves.dollars)} in {period}
              </b>
            )}
          </p>
          <p className="fine">
            {!code
              ? "What the bonds you hold today did in that time"
              : mine
                ? `On the ${cents(mine.cents)} of ${BOND_TEXT[code].name} you hold`
                : `The price of one token over ${period}`}
          </p>
          <Curve
            moves={moves}
            label={`${code ? "Price of " + BOND_TEXT[code].name : "Value of your bonds"}, ${period}`}
            show={(v) => (code || held.length === 1 ? "$" + v.toFixed(4) : usd(v))}
          />
        </>
      ) : (
        <div className="nothing">
          {code && <Flag code={code} />}
          <h3>No price history yet</h3>
          <p>These bonds only trade on the test network, so there is no market price to show.</p>
        </div>
      )}
      <div className="periods" role="group" aria-label="Period">
        {PERIODS.map(([name, d]) => (
          <button key={d} aria-pressed={d === days && !!moves} disabled={!moves} onClick={() => setDays(d)}>
            {name}
          </button>
        ))}
      </div>
      {moves && (
        <p className="fine">
          Real market prices, once a day{candles!.copiedOn ? `, copied on ${day(Date.parse(candles!.copiedOn) / 86_400_000)}` : ""}.
          {!code && missing.length > 0
            ? ` ${missing.map((h) => SHORT[h.code]).join(" and ")} bonds have none yet, so they are left out.`
            : code === "TESOURO" && days === 365
              ? " A single trade far off that week's price is left out."
              : ""}
        </p>
      )}
    </section>
  );
}
