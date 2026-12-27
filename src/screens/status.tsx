"use client";
import { useEffect, useState } from "react";
import { CODES, labelOf, type Market, PUBLIC_MARKET } from "@/lib/assets";
import prices from "@/config/prices.json";
import { usdFromRate } from "@/lib/money";
import { getQuotes, maxAdd, type Quotes } from "@/lib/quotes";
import { loadMarket } from "@/wallet/session";
import { cents, nameOfBond, usd } from "./format";
import { Flag } from "./parts";
import { RealMarkets } from "./realmarket";
import { Plain } from "./receipt";

/** Live stock of the test market, read from the ledger by the visitor's own browser. */
export function Status() {
  const [data, setData] = useState<{ quotes: Quotes; market: Market } | "offline" | null>(null);
  useEffect(() => {
    const load = async () => {
      const { market } = await loadMarket(PUBLIC_MARKET);
      setData({ market, quotes: await getQuotes(market) });
    };
    const run = () => void load().catch(() => setData("offline"));
    run();
    const t = setInterval(run, 30_000);
    return () => clearInterval(t);
  }, []);
  const live = data && data !== "offline" ? data : null;
  const max = live && maxAdd(live.quotes);
  return (
    <Plain
      title="Test market"
      intro="We run this market so that anyone can try a payment. Prices are copied from real markets on the dates below."
    >
      {data === "offline" && (
        <div className="none">
          <p>We could not reach the test network. We keep trying.</p>
        </div>
      )}
      {!data && <p role="status">Reading the market…</p>}
      {live && max && (
        <>
          <table>
            <thead>
              <tr>
                <th>Bond</th>
                <th>Price</th>
                <th className="hm">Price from</th>
                <th>In stock</th>
              </tr>
            </thead>
            <tbody>
              {CODES.map((c) => {
                const q = live.quotes.bonds[c];
                return (
                  <tr key={c}>
                    <td>
                      <span className="as">
                        <Flag code={c} />
                        <span>
                          {nameOfBond(c)}
                          <small>
                            {c}, {labelOf(live.market, c).toLowerCase()}
                          </small>
                        </span>
                      </span>
                    </td>
                    <td>{q ? "$" + usdFromRate(q.rate).toFixed(4) : "–"}</td>
                    <td className="hm">
                      {prices.bonds[c].date}
                      <small>{prices.bonds[c].source}</small>
                    </td>
                    <td>
                      {q ? Math.floor(Number(q.stock) / 1e7).toLocaleString("en-US") : "–"}
                      <small>{max[c] ? "Up to " + cents(max[c]) + " each time" : "Out of stock"}</small>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="fine">
            Ready to pay out: {usd(Number(live.quotes.usdc) / 1e7)} in test USDC, and{" "}
            {Math.floor(Number(live.quotes.xlm?.left ?? 0) / 1e7).toLocaleString("en-US")} test XLM at ${prices.xlm.usd} each (
            {prices.xlm.date}). When you pay, your bonds go back into stock for the next person.
          </p>
        </>
      )}
      <RealMarkets />
    </Plain>
  );
}
