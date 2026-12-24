"use client";
import { type ReactNode, useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { type Market, PUBLIC_MARKET } from "@/lib/assets";
import { type Entry, readHistory, type Row } from "@/lib/history";
import { explorerTx, isNotFound, list } from "@/lib/horizon";
import { REMOTE, type Remote } from "@/lib/networks";
import { loadMarket } from "@/wallet/session";
import { delivered, recipientOf, useArrival } from "./activity";
import { BOND_TEXT, codeText, qty, usd, when } from "./format";
import { ChainLinks, Flag, Out, Rows } from "./parts";

/** The frame around pages that need no account. */
export function Plain({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="shell">
      <header>
        <div className="w">
          <Logo />
          <a className="acct" href="/app">
            Open the app
          </a>
        </div>
      </header>
      <main>
        <div className="band slim">
          <div className="w">
            <h1>{title}</h1>
            {intro && <p>{intro}</p>}
          </div>
        </div>
        <div className="w page narrow">{children}</div>
      </main>
      <footer className="w">Runs on Stellar testnet. Tokens here have no value.</footer>
    </div>
  );
}

/** Rebuilds one payment from the public ledger. Nothing here comes from our servers. */
async function readPayment(hash: string): Promise<{ entry: Entry; market: Market } | null> {
  const market = await loadMarket(PUBLIC_MARKET)
    .then((r) => r.market)
    .catch(() => PUBLIC_MARKET);
  const rows = await list<Row>(`/transactions/${hash}/operations?limit=100`);
  const from = rows[0]?.from ?? rows[0]?.source_account;
  if (!from) return null;
  let entry = readHistory(from, market, rows).find((e) => e.kind === "pay");
  if (!entry) return null;
  if (entry.network !== "Stellar") {
    // The sale is the payer's transaction just before this one.
    const before = await list<Row>(
      `/accounts/${from}/operations?order=desc&cursor=${rows[0].paging_token}&limit=20`,
    );
    entry = readHistory(from, market, [...rows, ...before]).find((e) => e.hash === hash) ?? entry;
  }
  return { entry, market };
}

function Details({ entry, market }: { entry: Entry; market: Market }) {
  const arrival = useArrival(entry);
  const remote = entry.network === "Stellar" ? null : (entry.network as Remote);
  return (
    <>
      <div className="big">{entry.usd ? usd(Number(entry.usd)) : delivered(entry)}</div>
      <p className="lead">
        {entry.usd
          ? `paid in USDC on ${remote ? REMOTE[remote].label : "Stellar testnet"}`
          : "paid in XLM on Stellar testnet, because this wallet could not receive USDC yet"}
        , {when(entry.at)}
      </p>
      <Rows
        rows={[
          ["Status", arrival.text],
          ["They received", arrival.waiting ? "Not collected yet" : delivered(entry)],
          [
            "To",
            <span key="to" className="addr">
              {recipientOf(entry)}
            </span>,
          ],
        ]}
      />
      <ChainLinks hash={entry.hash} remote={remote} arrival={arrival.tx} />
      {entry.sold.length > 0 && (
        <>
          <h3>Paid from these savings</h3>
          <ul className="list">
            {entry.sold.map((s) => (
              <li key={s.code}>
                <Flag code={s.code} />
                <span className="who">
                  <b>{BOND_TEXT[s.code].name}</b>
                  <small>
                    {qty(Number(s.amount))} {codeText(market, s.code)}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {entry.saleHash && (
        <p className="fine">
          The bonds were sold in an earlier transaction. <Out href={explorerTx(entry.saleHash)}>See the sale</Out>
        </p>
      )}
    </>
  );
}

export function Receipt({ hash }: { hash: string }) {
  const [state, setState] = useState<"loading" | "missing" | "offline" | Awaited<ReturnType<typeof readPayment>>>(
    "loading",
  );
  const load = () => {
    setState("loading");
    if (!/^[0-9a-f]{64}$/.test(hash)) return setState("missing");
    readPayment(hash).then(
      (r) => setState(r ?? "missing"),
      (e) => setState(isNotFound(e) ? "missing" : "offline"),
    );
  };
  useEffect(load, [hash]);
  return (
    <Plain title="Payment receipt" intro="Read straight from the Stellar network. Anyone can check it.">
      {state === "loading" && <p role="status">Reading the public record…</p>}
      {state === "missing" && (
        <div className="none">
          <p>There is no Snipbond payment with this number on Stellar testnet. Check that you copied the whole link.</p>
          <a className="btn a" href="/app#activity">
            See your payments
          </a>
        </div>
      )}
      {state === "offline" && (
        <div className="none">
          <p>We could not reach the test network.</p>
          <button className="btn a" onClick={load}>
            Try again
          </button>
        </div>
      )}
      {state && typeof state === "object" && <Details {...state} />}
    </Plain>
  );
}
