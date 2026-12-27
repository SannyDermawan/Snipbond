"use client";
import { useEffect, useState } from "react";
import { type Code, CODES } from "@/lib/assets";
import { type Trial, TRIED, tryPayments } from "@/lib/realmarket";
import { BOND_TEXT, nameOfBond, qty } from "./format";
import { Flag, Rows } from "./parts";

type State = Trial | "offline" | undefined;
function useTrial(code: Code): State {
  const [trial, setTrial] = useState<State>();
  useEffect(() => {
    let live = true;
    tryPayments(code).then(
      (t) => live && setTrial(t),
      () => live && setTrial("offline"),
    );
    return () => {
      live = false;
    };
  }, [code]);
  return trial;
}
const lost = (n: number) => (n < 0.01 ? "Under $0.01" : "$" + n.toFixed(2));

/** The same payment, tried against the real buyers of one bond. Nothing is sent. */
export function RealMarket({ code }: { code: Code }) {
  const t = useTrial(code);
  const dead = t && t !== "offline" && TRIED.every((d) => t.sells[d] === null);
  return (
    <section className="card real">
      <h2>On the real market right now</h2>
      {!t ? (
        <p className="fine" role="status">
          Asking Stellar&apos;s real network…
        </p>
      ) : t === "offline" ? (
        <p className="fine">Stellar&apos;s real network did not answer.</p>
      ) : dead ? (
        <p className="fine">
          Nobody there buys {BOND_TEXT[code].name} for dollars yet. A payment from them would be cancelled, and you would
          keep your bonds.
        </p>
      ) : (
        <>
          <Rows
            rows={[
              ...TRIED.map((d): [string, string] => {
                const n = t.sells[d];
                return [`To pay $${d}`, n === null ? "Not enough buyers" : `Sells ${qty(n)} ${code}`];
              }),
              ...(t.lost === null ? [] : ([["Lost to the price on $20", lost(t.lost)]] as [string, string][])),
            ]}
          />
          <p className="fine">We only ask for the price. Nothing is signed or sent, and no real money moves.</p>
        </>
      )}
    </section>
  );
}

function Row({ code }: { code: Code }) {
  const t = useTrial(code);
  const cell = (d: (typeof TRIED)[number]) => {
    if (!t) return "…";
    if (t === "offline") return "–";
    const n = t.sells[d];
    return n === null ? "No buyers" : qty(n);
  };
  return (
    <tr>
      <td>
        <span className="as">
          <Flag code={code} />
          <span>
            {nameOfBond(code)}
            <small>{code}</small>
          </span>
        </span>
      </td>
      {TRIED.map((d) => (
        <td key={d}>{cell(d)}</td>
      ))}
      <td className="hm">{t && t !== "offline" && t.lost !== null ? lost(t.lost) : "–"}</td>
    </tr>
  );
}

/** All five, side by side, for the page about our test market. */
export function RealMarkets() {
  return (
    <section className="real">
      <h2>The same payments on the real market</h2>
      <p className="fine">
        What $5 and $20 would sell on Stellar&apos;s real network right now. We only ask for the price. Nothing is signed or
        sent.
      </p>
      <table>
        <thead>
          <tr>
            <th>Bonds sold</th>
            <th>For $5</th>
            <th>For $20</th>
            <th className="hm">Lost on $20</th>
          </tr>
        </thead>
        <tbody>
          {CODES.map((c) => (
            <Row key={c} code={c} />
          ))}
        </tbody>
      </table>
      <p className="fine">
        &quot;Lost&quot; is the gap to the middle between the best buyer and the best seller. The network fee is on top, under
        $0.01.
      </p>
    </section>
  );
}
