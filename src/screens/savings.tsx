"use client";
import { type Code, labelOf } from "@/lib/assets";
import { change30, valueLine } from "@/lib/candles";
import { usdFromRate } from "@/lib/money";
import type { Holding } from "@/lib/quotes";
import { totalOf, useApp, useData } from "./app-state";
import { BOND_TEXT, cents, kinds, qty, units } from "./format";
import { Flag, Icon, Rows } from "./parts";

function Chart({ line }: { line: number[] }) {
  const lo = Math.min(...line);
  const hi = Math.max(...line);
  const x = (i: number) => ((i / (line.length - 1)) * 600).toFixed(1);
  const y = (v: number) => (96 - ((v - lo) / (hi - lo || 1)) * 88).toFixed(1);
  const path = line.map((v, i) => (i ? "L" : "M") + x(i) + " " + y(v)).join("");
  return (
    <svg className="chart" viewBox="0 0 600 104" preserveAspectRatio="none" role="img" aria-label="Price over 90 days">
      <path d={path} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** The bond's real market price. It says nothing about what this account held in the past. */
function PriceHistory({ code }: { code: Code }) {
  const { candles } = useApp();
  if (!candles) return <p className="fine">Loading the price history…</p>;
  const series = candles.candles[code];
  const line = valueLine(candles.candles, { [code]: 1 }, 90);
  const change = change30(series);
  if (!line || change === null)
    return <p className="fine">We found no public dollar market for this bond, so there is no price history to show.</p>;
  return (
    <>
      <Chart line={line} />
      <p className="fine">
        Real market price over the last 90 days{candles.copiedOn ? ", copied on " + candles.copiedOn : ""}.{" "}
        {Math.abs(change).toFixed(1)}% {change < 0 ? "lower" : "higher"} than 30 days ago.
      </p>
    </>
  );
}

function Bond({ h }: { h: Holding }) {
  const { setModal, setPrefill, go, loadCandles } = useApp();
  const { market } = useData();
  const { name, about } = BOND_TEXT[h.code];
  const code = h.code === "USDC" ? null : (h.code as Code);
  const label = code && labelOf(market, code);
  return (
    <details name="bond" onToggle={(e) => e.currentTarget.open && loadCandles()}>
      <summary>
        <Flag code={h.code} />
        <span className="who">
          <b>{name}</b>
          <small>{h.units ? `${units(h.units)} ${h.code}` : "None yet"}</small>
        </span>
        <span className="sum">{cents(h.cents)}</span>
        <Icon k="down" />
      </summary>
      <div className="more">
        <p>{about}</p>
        {code && <PriceHistory code={code} />}
        <Rows
          rows={[
            ["You have", `${units(h.units)} ${h.code}`],
            ...(code
              ? ([
                  ["Price of one", h.rate ? "$" + usdFromRate(h.rate).toFixed(4) : "Nobody is buying right now"],
                  [
                    "Kind of test token",
                    label === "Practice copy"
                      ? "Practice copy made by Snipbond"
                      : label === "Testnet only"
                        ? "Official, but it exists on testnet only"
                        : "Official, from the issuer",
                  ],
                ] as [string, string][])
              : []),
          ]}
        />
        <div className="does">
          <button
            className="btn a"
            disabled={!h.cents}
            onClick={() => {
              setPrefill({ to: "", network: "", from: [h.code] });
              go("pay");
            }}
          >
            Pay from this
          </button>
          {code && (
            <button className="btn" onClick={() => setModal({ kind: "add", code })}>
              Add more
            </button>
          )}
        </div>
      </div>
    </details>
  );
}

export function Savings() {
  const { holdings, balances } = useData();
  const shown = holdings.filter((h) => h.code !== "USDC" || h.units);
  const held = holdings.filter((h) => h.units).length;
  return (
    <>
      <div className="band slim">
        <div className="w">
          <h1>Savings</h1>
          <p>{held ? `${cents(totalOf(holdings))} in ${kinds(held)}` : "Nothing here yet. Open a bond below to add some."}</p>
        </div>
      </div>
      <div className="w page narrow">
        {shown.map((h) => (
          <Bond key={h.code} h={h} />
        ))}
        <p className="fine">
          This account also holds {qty(Number(balances.xlm))} XLM. Stellar takes its small network fees from that.
        </p>
      </div>
    </>
  );
}
