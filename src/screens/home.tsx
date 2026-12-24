"use client";
import { networkOf } from "@/lib/address";
import { totalOf, useApp, useData } from "./app-state";
import { EntryRow } from "./activity";
import { BOND_TEXT, cents, codeText, initials, kinds, usd } from "./format";
import { Flag, Strip } from "./parts";

export function Home() {
  const { contacts, pending, setModal, setPrefill, go } = useApp();
  const { holdings, market, history, waiting } = useData();
  const total = totalOf(holdings);
  const held = holdings.filter((h) => h.units);
  return (
    <>
      <div className="band">
        <div className="w hero">
          <div>
            <h1 className="quiet">Your savings</h1>
            <div className="total" data-total>
              {cents(total)}
            </div>
          </div>
          {total > 0 ? (
            <div className="does">
              <a className="btn a" href="#pay">
                Pay someone
              </a>
              <button className="btn" onClick={() => setModal({ kind: "add", code: "ALL" })}>
                Add test bonds
              </button>
            </div>
          ) : (
            <div className="start">
              <p>Your account is open and empty. You need some savings before you can pay someone.</p>
              <button className="btn a l" onClick={() => setModal({ kind: "add", code: "ALL" })}>
                Get free test bonds
              </button>
            </div>
          )}
          {total > 0 && <Strip holdings={holdings} />}
        </div>
      </div>
      {pending.map((p) => (
        <div className="notice" key={p.sale}>
          <p>
            <b>
              {cents(p.cents)} for {p.network} has not left yet.
            </b>{" "}
            The bonds are sold and the dollars are in your wallet. One more approval sends them.
          </p>
          <button className="btn" onClick={() => setModal({ kind: "continue", pending: p })}>
            Continue sending
          </button>
        </div>
      ))}
      {waiting.map((h) => (
        <div className="notice good" key={h.id}>
          <p>
            <b>{usd(Number(h.amount))} is waiting for you.</b> Someone paid you in USDC. Approve once to collect it.
          </p>
          <a className="btn" href={"/claim/" + h.id}>
            Collect it
          </a>
        </div>
      ))}
      <div className="w page two">
        {held.length > 0 ? (
          <section>
            <div className="head">
              <h2>What you own</h2>
              <a className="lk" href="#savings">
                See details
              </a>
            </div>
            <ul className="list">
              {held.map((h) => (
                <li key={h.code}>
                  <Flag code={h.code} />
                  <span className="who">
                    <b>{BOND_TEXT[h.code].name}</b>
                    <small>{codeText(market, h.code)}</small>
                  </span>
                  <span className="sum">{cents(h.cents)}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <section>
            <h2>How a payment works</h2>
            <ol className="how">
              <li>You keep your savings in bonds.</li>
              <li>You type an amount and paste the other person&apos;s wallet address.</li>
              <li>Snipbond sells just enough of your bonds, and they get dollars.</li>
            </ol>
          </section>
        )}
        {(contacts.length > 0 || history.length > 0) && (
          <div>
            {contacts.length > 0 && (
              <section>
                <div className="head">
                  <h2>Pay again</h2>
                  <a className="lk" href="#contacts">
                    All contacts
                  </a>
                </div>
                <div className="faces">
                  {contacts.slice(0, 5).map((c) => (
                    <button
                      key={c.address + c.network}
                      onClick={() => {
                        setPrefill({ to: c.address, network: c.network ?? "", from: [] });
                        go("pay");
                      }}
                    >
                      <span className="face">{initials(c.name)}</span>
                      <b>{c.name}</b>
                      <small>{networkOf(c.address, c.network)}</small>
                    </button>
                  ))}
                </div>
              </section>
            )}
            {history.length > 0 && (
              <section>
                <div className="head">
                  <h2>Latest</h2>
                  <a className="lk" href="#activity">
                    See all
                  </a>
                </div>
                <ul className="list">
                  {history.slice(0, 4).map((e) => (
                    <EntryRow key={e.hash} entry={e} />
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
      {total > 0 && held.length > 0 && <p className="w fine">{kinds(held.length)}, valued at today&apos;s test prices.</p>}
    </>
  );
}
