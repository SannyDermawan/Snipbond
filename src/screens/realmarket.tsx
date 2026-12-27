"use client";
import { useEffect, useState } from "react";
import { type Code, CODES } from "@/lib/assets";
import type { Part } from "@/lib/pay";
import { NO_MARKET, TOO_MUCH, type Trial, TRIED, trySale } from "@/lib/realmarket";
import { cents, nameOfBond, qty, usd } from "./format";
import { Flag } from "./parts";

const percent = (n: number) => (n < 0.0001 ? "under 0.01%" : (n * 100).toFixed(2) + "%");
const isBad = (t: Trial) => t.lost !== null && t.lost > TOO_MUCH;

/**
 * Asks Stellar's real network what this same payment would sell there. It stands apart from the payment, because
 * the payment itself runs on testnet. Nothing is signed or sent.
 */
export function MainnetCheck({ parts }: { parts: Part[] }) {
  const [state, setState] = useState<"idle" | "asking" | "offline" | (Trial & Part)[]>("idle");
  // Dollars that are already in the wallet are not sold, so they have no price to check.
  const bonds = parts.filter((p) => p.code !== "USDC");
  if (!bonds.length) return null;
  const waits = bonds.filter((p) => NO_MARKET.includes(p.code as Code));
  const sold = bonds.filter((p) => !waits.includes(p));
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
  const tried = state === "offline" ? [] : state;
  const names = (some: Part[]) => some.map((t) => nameOfBond(t.code)).join(" or ");
  const none = tried.filter((t) => t.sells === null);
  const bad = tried.filter(isBad);
  const worth = tried.reduce((a, t) => a + t.worth, 0);
  const lost = 1 - tried.reduce((a, t) => a + t.cents / 100, 0) / worth;
  return (
    <section className="mainnet" role="status">
      <h3>The same payment on mainnet</h3>
      {waits.map((p) => (
        <p key={p.code}>
          <b>{nameOfBond(p.code)} have no market on mainnet yet.</b> The real {p.code} token is already there, but
          almost nobody trades it, so its mainnet price can&apos;t be checked. You can still pay with it here on
          testnet.
        </p>
      ))}
      {waits.length > 0 && sold.length > 0 && <p>For the rest of this payment:</p>}
      {state === "offline" ? (
        <p>Stellar&apos;s real network did not answer.</p>
      ) : sold.length === 0 ? null : (
        <>
          <p>
            <b>
              {none.length
                ? `It would not go through. Nobody there buys enough ${names(none)} for dollars yet.`
                : bad.length
                  ? `It would be cancelled, and you would keep your bonds. The few buyers of ${names(bad)} there pay too little.`
                  : `It would go through, and lose ${percent(Math.max(0, lost))} to the price.`}
            </b>
          </p>
          <ul>
            {state.map((t) => (
              <li key={t.code}>
                {t.sells === null
                  ? `No buyers for ${cents(t.cents)} of ${t.code}`
                  : `${qty(t.sells)} ${t.code}${isBad(t) ? `, worth about ${usd(t.worth)},` : ""} for ${cents(t.cents)}`}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="fine">
        {sold.length ? "Real prices, asked just now. " : ""}No money was sent, and your payment stays on testnet.
      </p>
      {sold.length > 0 && (
        <button type="button" className="lk" onClick={check}>
          Check again
        </button>
      )}
    </section>
  );
}

function Row({ code }: { code: Code }) {
  const [tries, setTries] = useState<Trial[] | "offline">();
  const waits = NO_MARKET.includes(code);
  useEffect(() => {
    if (waits) return;
    let live = true;
    Promise.all(TRIED.map((d) => trySale(code, d))).then(
      (t) => live && setTries(t),
      () => live && setTries("offline"),
    );
    return () => {
      live = false;
    };
  }, [code, waits]);
  const cell = (i: number) => {
    if (waits) return "No market yet";
    if (!tries) return "…";
    if (tries === "offline") return "–";
    const t = tries[i];
    return t.sells === null ? "No buyers" : isBad(t) ? "No fair price" : qty(t.sells);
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
      <td className="hm">{gone === null ? "–" : percent(gone)}</td>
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
        under $0.01. A sale that would lose more than 5% counts as no fair price, because Snipbond would cancel it.
      </p>
    </section>
  );
}
