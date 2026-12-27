"use client";
import { type Code, CODES } from "@/lib/assets";
import { usdFromRate } from "@/lib/money";
import type { Holding } from "@/lib/quotes";
import { totalOf, useApp, useData } from "./app-state";
import { Doing } from "./chart";
import { RealMarket } from "./realmarket";
import { BOND_TEXT, cents, codeText, qty, units } from "./format";
import { Flag, Icon, useWide } from "./parts";

/** One bond in its own colour. On large screens it also switches the chart. */
function Card({ h, onPick, on }: { h: Holding; onPick?: () => void; on?: boolean }) {
  const { market } = useData();
  const Tag = onPick ? "button" : "div";
  return (
    <Tag className={"bond one b-" + h.code} onClick={onPick} aria-pressed={onPick && !!on}>
      <Flag code={h.code} />
      <b>{BOND_TEXT[h.code].name}</b>
      <span>{cents(h.cents)}</span>
      <small>
        {codeText(market, h.code)}
        {h.rate && h.code !== "USDC" && `, $${usdFromRate(h.rate).toFixed(4)} each`}
      </small>
    </Tag>
  );
}
/** What someone can do with one bond, and what it is. */
function One({ h }: { h: Holding }) {
  const { setModal, setPrefill, go } = useApp();
  return (
    <>
      <div className="pair">
        <button
          className="btn a"
          disabled={!h.cents}
          onClick={() => {
            setPrefill({ to: "", network: "", from: [h.code] });
            go("pay");
          }}
        >
          <Icon k="pay" />
          Pay from this
        </button>
        {h.code !== "USDC" && (
          <button className="btn w" onClick={() => setModal({ kind: "add", code: h.code as Code })}>
            <Icon k="add" />
            Add more
          </button>
        )}
      </div>
      {h.code !== "USDC" && <RealMarket key={h.code} code={h.code} />}
      <section className="card">
        <h2>Good to know</h2>
        <p className="fine">{BOND_TEXT[h.code].about}</p>
        <p className="fine">
          You have {units(h.units)} {h.code}.{!h.rate && h.units > 0n && " Nobody is buying it right now."}
        </p>
      </section>
    </>
  );
}

export function Savings() {
  const { bond, setBond, setModal } = useApp();
  const { holdings, balances, market } = useData();
  const held = holdings.filter((h) => h.cents);
  const none = CODES.filter((c) => !held.some((h) => h.code === c));
  const open = holdings.find((h) => h.code === bond);
  const wide = useWide();
  const others = none.length > 0 && (
    <ul className="card list more">
      {none.map((c) => (
        <li key={c}>
          <Flag code={c} />
          <span className="who">
            <b>{BOND_TEXT[c].name}</b>
            <small>None yet</small>
          </span>
          <button className="lk" onClick={() => setModal({ kind: "add", code: c })} aria-label={"Add " + BOND_TEXT[c].name}>
            Add
          </button>
        </li>
      ))}
    </ul>
  );
  const xlm = (
    <p className="fine out">
      This account also holds {qty(Number(balances.xlm))} XLM. Stellar takes its small network fees from that.
    </p>
  );
  if (wide)
    return (
      <div className="desk">
        <div className="col">
          <div className="saved">
            <div>
              <span>Your savings</span>
              <strong>{cents(totalOf(holdings))}</strong>
            </div>
            <button className="btn" onClick={() => setModal({ kind: "add", code: "ALL" })}>
              <Icon k="add" />
              Add test bonds
            </button>
          </div>
          <Doing holdings={holdings} />
          {xlm}
        </div>
        <div className="col">
          {held.map((h) => (
            <Card key={h.code} h={h} on={bond === h.code} onPick={() => setBond(bond === h.code ? "ALL" : h.code)} />
          ))}
          {others}
          {open ? (
            <One h={open} />
          ) : (
            <>
              <section className="card">
                <h2>Good to know</h2>
                <p className="fine">
                  Bond prices move every day, so your savings can go down as well as up. Pick a bond to see how it did.
                </p>
              </section>
              <a className="btn a" href="#pay">
                <Icon k="pay" />
                Pay someone
              </a>
            </>
          )}
        </div>
      </div>
    );
  return (
    <>
      <Doing holdings={holdings} />
      {open ? (
        <>
          <Card h={open} />
          <One h={open} />
        </>
      ) : (
        held.length > 0 && (
          <ul className="card list held">
            {held.map((h) => (
              <li key={h.code}>
                <button
                  onClick={() => {
                    setBond(h.code);
                    scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <Flag code={h.code} />
                  <span className="who">
                    <b>{BOND_TEXT[h.code].name}</b>
                    <small>{codeText(market, h.code)}</small>
                  </span>
                  <span className="sum">{cents(h.cents)}</span>
                  <Icon k="r" />
                </button>
              </li>
            ))}
          </ul>
        )
      )}
      {others}
      {xlm}
    </>
  );
}
