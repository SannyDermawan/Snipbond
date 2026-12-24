"use client";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { CODES, labelOf, type Market, PUBLIC_MARKET } from "@/lib/assets";
import prices from "@/config/prices.json";
import { usdFromRate } from "@/lib/money";
import { getQuotes, maxAdd, type Quotes } from "@/lib/quotes";
import { loadMarket } from "@/wallet/session";
import { cents, usd } from "./format";
import { Flag } from "./parts";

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
    <div className="gate">
      <div className="hd">
        <Logo />
        <span className="nt">Testnet</span>
      </div>
      <div className="mid" style={{ width: "min(860px, 100%)" }}>
        <h1>Test market</h1>
        <p className="mu" style={{ marginBottom: 20 }}>
          We run this market so that every visitor can try a payment. Prices are copied from real markets on the dates
          below. When you pay, your bonds go back into stock for the next person.
        </p>
        <div className="c">
          {data === "offline" && (
            <div className="empty">We could not reach the test network. Trying again shortly.</div>
          )}
          {!data && (
            <div className="empty" role="status">
              Reading the market…
            </div>
          )}
          {live && max && (
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Price</th>
                  <th className="hm">Price from</th>
                  <th>In stock</th>
                  <th className="hm">Free test bonds</th>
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
                            <b>{c}</b>
                            <small>{labelOf(live.market, c)}</small>
                          </span>
                        </span>
                      </td>
                      <td>{q ? "$" + usdFromRate(q.rate).toFixed(4) : "–"}</td>
                      <td className="hm">
                        {prices.bonds[c].date}
                        <small>{prices.bonds[c].source}</small>
                      </td>
                      <td>{q ? Math.floor(Number(q.stock) / 1e7).toLocaleString("en-US") : "–"}</td>
                      <td className="hm">{max[c] ? "Up to " + cents(max[c]) : "Out of stock"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {live && (
          <p className="mu nte">Dollars available to pay out: {usd(Number(live.quotes.usdc) / 1e7)} in test USDC.</p>
        )}
      </div>
      <p className="mu" style={{ fontSize: 13 }}>
        Runs on Stellar testnet. Tokens here have no real value.
      </p>
    </div>
  );
}
