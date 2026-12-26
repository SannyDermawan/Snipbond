"use client";
import { useEffect, useRef, useState } from "react";
import type { Code } from "@/lib/assets";
import { movesOf } from "@/lib/candles";
import { totalOf, useApp, useData } from "./app-state";
import { EntryRow } from "./activity";
import { cents, usd } from "./format";
import { Flag, Icon, Stack, useWide } from "./parts";
import { Pay } from "./pay";

/** What the bonds held today did in a month, as a small way into Savings. */
function Month() {
  const { candles, loadCandles, setBond } = useApp();
  const { holdings } = useData();
  useEffect(() => {
    // After the page itself, so it never slows the first view.
    const t = setTimeout(loadCandles, 600);
    return () => clearTimeout(t);
  }, []);
  const bonds = holdings.filter((h) => h.code !== "USDC" && h.cents) as { code: Code; cents: number }[];
  const m = candles && movesOf(candles.candles, bonds, 30);
  if (!m) return null;
  return (
    <a className="moved" href="#savings" onClick={() => setBond("ALL")}>
      <b className={m.dollars < 0 ? "down" : "up"}>{(m.dollars < 0 ? "" : "+") + usd(m.dollars)}</b> in 1 month
      <Icon k="r" />
    </a>
  );
}

function Notices() {
  const { pending, setModal } = useApp();
  const { waiting } = useData();
  return (
    <>
      {pending.map((p) => (
        <div className="notice" key={p.sale}>
          <p>
            <b>
              {p.sent
                ? `We lost the connection while sending ${cents(p.cents)} to ${p.network}.`
                : `Your ${cents(p.cents)} payment to ${p.network} stopped half way.`}
            </b>{" "}
            {p.sent
              ? "Continue, and we first check if it arrived, so it is never sent twice."
              : "The bonds are sold and the dollars are safe in your wallet. Continue to send them."}
          </p>
          <button className="btn s" onClick={() => setModal({ kind: "continue", pending: p })}>
            Continue sending
          </button>
        </div>
      ))}
      {waiting.map((h) => (
        <div className="notice good" key={h.id}>
          <p>
            <b>{usd(Number(h.amount))} is waiting for you.</b> Someone paid you in USDC. Approve once to collect it.
          </p>
          <a className="btn s" href={"/claim/" + h.id}>
            Collect it
          </a>
        </div>
      ))}
    </>
  );
}

/** The newest payments. Beside the bond cards it shows as many whole rows as their height has room for. */
function Latest() {
  const { history } = useData();
  const wide = useWide();
  const box = useRef<HTMLElement>(null);
  const [rows, setRows] = useState(3);
  useEffect(() => {
    const el = box.current;
    if (!el || !wide) return setRows(3);
    const watch = new ResizeObserver(() => setRows(Math.max(1, Math.floor((el.clientHeight - 64) / 58))));
    watch.observe(el);
    return () => watch.disconnect();
  }, [wide, !history.length]);
  if (!history.length) return null;
  return (
    <section className="card latest" ref={box}>
      <div className="head">
        <h2>Latest</h2>
        <a className="lk" href="#activity">
          See all
        </a>
      </div>
      <ul className="list">
        {history.slice(0, rows).map((e) => (
          <EntryRow key={e.hash} entry={e} short={wide} />
        ))}
      </ul>
      {wide && history.length < rows && history.length < 4 && <p className="fine">Your next payments show up here.</p>}
    </section>
  );
}

/** What a new account sees until it holds something. */
function Empty() {
  const { setModal } = useApp();
  return (
    <>
      <div className="blank first">
        <div className="fan">
          <Flag code="TESOURO" />
          <Flag code="GILTS" />
          <Flag code="USTRY" />
        </div>
        <h2>No bonds here yet</h2>
        <p>Get free ones and try your first payment</p>
      </div>
      <button className="btn a" onClick={() => setModal({ kind: "add", code: "ALL" })}>
        <Icon k="add" />
        Get free test bonds
      </button>
      <section className="card">
        <h2>How a payment works</h2>
        <ol className="how">
          <li>You keep your savings in bonds</li>
          <li>You type an amount and paste a wallet address</li>
          <li>Snipbond sells just enough, and they get dollars</li>
        </ol>
      </section>
    </>
  );
}

export function Home() {
  const { setModal } = useApp();
  const { holdings } = useData();
  const wide = useWide();
  const total = totalOf(holdings);
  const add = (word: string) => (
    <button className="btn" onClick={() => setModal({ kind: "add", code: "ALL" })}>
      <Icon k="add" />
      {word}
    </button>
  );
  return (
    <>
      <div className="saved">
        <div>
          <span>Your savings</span>
          <strong data-total>{cents(total)}</strong>
        </div>
        {total > 0 && <Month />}
        {total > 0 && wide && add("Add test bonds")}
      </div>
      <Notices />
      {total > 0 ? (
        <div className="desk">
          <Stack holdings={holdings.filter((h) => h.cents)} />
          {!wide && (
            <div className="pair first">
              <a className="btn a" href="#pay">
                <Icon k="pay" />
                Pay someone
              </a>
              {add("Add")}
            </div>
          )}
          <Latest />
          {wide && <Pay band />}
        </div>
      ) : (
        <div className="desk new">
          <Empty />
          <Latest />
        </div>
      )}
    </>
  );
}
