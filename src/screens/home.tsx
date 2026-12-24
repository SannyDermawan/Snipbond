"use client";
import { useState } from "react";
import { type Code, CODES, labelOf } from "@/lib/assets";
import { networkOf } from "@/lib/address";
import { change30, valueLine } from "@/lib/candles";
import { usdFromRate } from "@/lib/money";
import { useApp, useData } from "./app-state";
import { EntryRow } from "./activity";
import { BOND_TEXT, cents, initials, units, usd } from "./format";
import { Flag, Icon } from "./parts";

const RANGES = { "1W": 8, "1M": 31, "3M": 90 } as const;
type Range = keyof typeof RANGES;

function Chart({ line, range }: { line: number[]; range: Range }) {
  const lo = Math.min(...line);
  const hi = Math.max(...line);
  const x = (i: number) => ((i / (line.length - 1)) * 800).toFixed(1);
  const y = (v: number) => (140 - ((v - lo) / (hi - lo || 1)) * 125).toFixed(1);
  const d = line.map((v, i) => (i ? "L" : "M") + x(i) + " " + y(v)).join("");
  return (
    <svg
      className="ch"
      viewBox="0 0 800 150"
      preserveAspectRatio="none"
      role="img"
      aria-label={"Savings value over " + range}
    >
      <path d={d + "L800 150L0 150Z"} fill="#2b62ea" opacity=".2" />
      <path d={d} fill="none" stroke="#7ea6ff" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="mu">–</span>;
  return <span className={value < 0 ? "dn" : "up"}>{(value > 0 ? "+" : "") + value.toFixed(2) + "%"}</span>;
}

export function Home() {
  const { candles, contacts, pending, setModal, setPrefill, go } = useApp();
  const { holdings, market, history } = useData();
  const [range, setRange] = useState<Range>("1M");
  const total = holdings.reduce((t, h) => t + h.cents, 0);
  const amounts = Object.fromEntries(holdings.map((h) => [h.code, Number(h.units) / 1e7])) as Record<Code, number>;
  const line = candles && total ? valueLine(candles.candles, amounts, RANGES[range]) : null;
  const month = candles && total ? valueLine(candles.candles, amounts, 31) : null;
  const gain = month ? month.at(-1)! - month[0] : null;
  return (
    <>
      {pending.map((p) => (
        <div className="c pd wait" key={p.sale}>
          <div>
            <b>
              {cents(p.cents)} for {p.network} has not left yet
            </b>
            <p className="mu">The bonds are sold and the dollars are in your wallet. One more approval sends them.</p>
          </div>
          <button className="btn a" onClick={() => setModal({ kind: "continue", pending: p })}>
            Continue sending
          </button>
        </div>
      ))}
      <div className="g">
        <div className="st">
          <div className="c pd">
            <div className="bt">
              <div>
                <span className="mu">Total savings</span>
                <div className="bal num">{cents(total)}</div>
                {gain !== null && (
                  <>
                    <span className={gain < 0 ? "dn num" : "up num"}>{(gain < 0 ? "" : "+") + usd(gain)}</span>{" "}
                    <span className="mu">past 30 days</span>
                  </>
                )}
              </div>
              <div className="bb">
                <a className="btn a" href="#pay">
                  <Icon k="pay" />
                  Pay
                </a>
                <button className="btn" onClick={() => setModal({ kind: "add", code: total ? "TESOURO" : "ALL" })}>
                  <Icon k="plus" />
                  Add
                </button>
              </div>
            </div>
            {line && (
              <>
                <Chart line={line} range={range} />
                <div className="sg" style={{ marginTop: 12 }}>
                  {(Object.keys(RANGES) as Range[]).map((r) => (
                    <button
                      key={r}
                      className={r === range ? "on" : ""}
                      aria-pressed={r === range}
                      onClick={() => setRange(r)}
                    >
                      {r}
                    </button>
                  ))}
                  <span className="mu src">
                    {candles!.copiedOn
                      ? "Market prices copied on " + candles!.copiedOn
                      : "Real market prices for the bonds you hold now"}
                    {amounts.GILTS ? ", without GILTS" : ""}
                  </span>
                </div>
              </>
            )}
          </div>
          <div className="c">
            <div className="h">
              <h2>Your bonds</h2>
              <a href="#savings">View all</a>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th className="hm">Price</th>
                  <th className="hm">30 days</th>
                  <th>Value</th>
                </tr>
              </thead>
              <tbody>
                {holdings.map((h) => {
                  const label = labelOf(market, h.code);
                  return (
                    <tr key={h.code}>
                      <td>
                        <span className="as">
                          <Flag code={h.code} />
                          <span>
                            <b>{BOND_TEXT[h.code].name}</b>
                            <small>{label === "Official test token" ? h.code : h.code + " · " + label}</small>
                          </span>
                        </span>
                      </td>
                      <td className="hm">{h.rate ? "$" + usdFromRate(h.rate).toFixed(4) : "–"}</td>
                      <td className="hm">
                        <Change value={change30(candles?.candles[h.code])} />
                      </td>
                      <td>
                        {cents(h.cents)}
                        <small>{units(h.units)}</small>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <div className="st">
          <div className="c">
            <div className="h">
              <h2>Pay again</h2>
              <a href="#contacts">Contacts</a>
            </div>
            {contacts.length ? (
              <ul className="ls">
                {contacts.slice(0, 3).map((c) => (
                  <li key={c.address + c.network}>
                    <button
                      onClick={() => {
                        setPrefill({ to: c.address, network: c.network ?? "", name: c.name, from: [] });
                        go("pay");
                      }}
                    >
                      <span className="av">{initials(c.name)}</span>
                      <span className="who">
                        <b>{c.name}</b>
                        <small>{networkOf(c.address, c.network)}</small>
                      </span>
                      <span className="r mu">
                        <Icon k="r" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty">Save a contact and pay them again in two clicks.</div>
            )}
          </div>
          <div className="c">
            <div className="h">
              <h2>Recent activity</h2>
              <a href="#activity">View all</a>
            </div>
            {history.length ? (
              <ul className="ls">
                {history.slice(0, 4).map((e) => (
                  <EntryRow key={e.hash} entry={e} />
                ))}
              </ul>
            ) : (
              <div className="empty">Nothing here yet.</div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
