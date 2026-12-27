"use client";
import { useEffect, useState } from "react";
import { type Code, CODES } from "@/lib/assets";
import type { Part } from "@/lib/pay";
import { type Trial, TRIED, trySale } from "@/lib/realmarket";
import { cents, nameOfBond, qty } from "./format";
import { Flag } from "./parts";

const lost = (n: number) => (n < 0.01 ? "under $0.01" : "$" + n.toFixed(2));

/**
 * Asks Stellar's real network what this same payment would sell there. It stands apart from the payment, because
 * the payment itself runs on testnet. Nothing is signed or sent.
 */
export function MainnetCheck({ parts }: { parts: Part[] }) {
  const [state, setState] = useState<"idle" | "asking" | "offline" | (Trial & Part)[]>("idle");
  // Dollars that are already in the wallet are not sold, so they have no price to check.
  const sold = parts.filter((p) => p.code !== "USDC");
  if (!sold.length) return null;
  const check = () => {
    setState("asking");
    Promise.all(sold.map(async (p) => ({ ...p, ...(await trySale(p.code as Code, p.cents / 100)) }))).then(
      setState,
      () => setState("offline"),
    );
  };
  if (state === "idle" || state === "asking")
    return (
      <button type="button" className="btn w s check" onClick={check} disabled={state === "asking"}>
        {state === "asking" ? "Checking mainnet…" : "Check mainnet price"}
      </button>
    );
  const none = state !== "offline" && state.filter((t) => t.sells === null);
  const total = state !== "offline" ? state.reduce((a, t) => a + (t.lost ?? 0), 0) : 0;
  return (
    <section className="mainnet" role="status">
      <h3>The same payment on mainnet</h3>
      {state === "offline" ? (
        <p>Stellar&apos;s real network did not answer.</p>
      ) : (
        <>
          <p>
            <b>
              {none && none.length
                ? `It would not go through. Nobody there buys enough ${none.map((t) => nameOfBond(t.code)).join(" or ")} for dollars yet.`
                : `It would go through, and lose ${lost(total)} to the price.`}
            </b>
          </p>
          <ul>
            {state.map((t) => (
              <li key={t.code}>
                {t.sells === null
                  ? `No buyers for ${cents(t.cents)} of ${t.code}`
                  : `${qty(t.sells)} ${t.code} for ${cents(t.cents)}`}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="fine">Real prices, asked just now. No money was sent, and your payment stays on testnet.</p>
      <button type="button" className="lk" onClick={check}>
        Check again
      </button>
    </section>
  );
}

function Row({ code }: { code: Code }) {
  const [tries, setTries] = useState<Trial[] | "offline">();
  useEffect(() => {
    let live = true;
    Promise.all(TRIED.map((d) => trySale(code, d))).then(
      (t) => live && setTries(t),
      () => live && setTries("offline"),
    );
    return () => {
      live = false;
    };
  }, [code]);
  const cell = (i: number) => {
    if (!tries) return "…";
    if (tries === "offline") return "–";
    const n = tries[i].sells;
    return n === null ? "No buyers" : qty(n);
  };
  const gone = tries && tries !== "offline" ? tries[TRIED.length - 1].lost : null;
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
      {TRIED.map((d, i) => (
        <td key={d}>{cell(i)}</td>
      ))}
      <td className="hm">{gone === null ? "–" : lost(gone)}</td>
    </tr>
  );
}

/** All five, side by side, for the page about our test market. */
export function RealMarkets() {
  return (
    <section className="real">
      <h2>The same payments on mainnet</h2>
      <p className="fine">
        What $5 and $20 would sell on Stellar&apos;s real network right now. We only ask for the price. Nothing is
        signed or sent.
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
        &quot;Lost&quot; is the gap to the middle between the best buyer and the best seller. The network fee is on top,
        under $0.01.
      </p>
    </section>
  );
}
