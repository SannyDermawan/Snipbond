"use client";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { labelOf, PUBLIC_MARKET, type Market } from "@/lib/assets";
import type { Entry } from "@/lib/history";
import { readHistory } from "@/lib/history";
import { REMOTE, type Remote } from "@/lib/networks";
import { explorerTx, horizon, isNotFound } from "@/lib/stellar";
import { loadMarket } from "@/wallet/session";
import { recipientOf, useArrival } from "./activity";
import { qty, usd, when } from "./format";
import { Out, Rows } from "./parts";

/** Rebuilds one payment from the public ledger. Nothing here comes from our servers. */
async function readPayment(hash: string): Promise<{ entry: Entry; market: Market } | null> {
  const market = await loadMarket(PUBLIC_MARKET)
    .then((r) => r.market)
    .catch(() => PUBLIC_MARKET);
  const page = await horizon.operations().forTransaction(hash).limit(100).call();
  const rows = page.records as unknown as Parameters<typeof readHistory>[2];
  const from = rows[0]?.from ?? (page.records[0] as { source_account?: string })?.source_account;
  if (!from) return null;
  let entry = readHistory(from, market, rows).find((e) => e.kind === "pay");
  if (!entry) return null;
  if (entry.network !== "Stellar") {
    // The sale is the payer's transaction just before this one.
    const first = page.records[0];
    const before = await horizon
      .operations()
      .forAccount(from)
      .order("desc")
      .cursor(first.paging_token)
      .limit(20)
      .call();
    const all = readHistory(from, market, [...rows, ...(before.records as unknown as typeof rows)]);
    entry = all.find((e) => e.hash === hash) ?? entry;
  }
  return { entry, market };
}

function Details({ entry, market }: { entry: Entry; market: Market }) {
  const arrival = useArrival(entry);
  const remote = entry.network === "Stellar" ? null : (entry.network as Remote);
  return (
    <>
      <div className="big num">{usd(Number(entry.usd))}</div>
      <p className="mu" style={{ margin: "4px 0 14px" }}>
        paid in USDC on {remote ? REMOTE[remote].label : "Stellar testnet"}, {when(entry.at)}
      </p>
      <Rows
        rows={[
          ["Status", arrival.text],
          [
            "To",
            <span key="to" className="mono full">
              {recipientOf(entry)}
            </span>,
          ],
          [
            "Paid from",
            entry.sold.length
              ? entry.sold.map((s) => (
                  <span key={s.code} style={{ display: "block" }}>
                    {qty(Number(s.amount))} {s.code}
                    <small className="mu"> {labelOf(market, s.code)}</small>
                  </span>
                ))
              : "USDC",
          ],
          ...(entry.saleHash
            ? ([
                [
                  "Bond sale",
                  <Out key="s" href={explorerTx(entry.saleHash)}>
                    View on Stellar
                  </Out>,
                ],
              ] as [string, React.ReactNode][])
            : []),
          [
            remote ? "Transfer" : "Transaction",
            <Out key="t" href={explorerTx(entry.hash)}>
              View on Stellar
            </Out>,
          ],
          ...(remote && arrival.tx
            ? ([
                [
                  "Arrival",
                  <Out key="a" href={REMOTE[remote].tx(arrival.tx)}>
                    View on {remote}
                  </Out>,
                ],
              ] as [string, React.ReactNode][])
            : []),
        ]}
      />
    </>
  );
}

export function Receipt({ hash }: { hash: string }) {
  const [state, setState] = useState<"loading" | "missing" | "offline" | Awaited<ReturnType<typeof readPayment>>>(
    "loading",
  );
  useEffect(() => {
    if (!/^[0-9a-f]{64}$/.test(hash)) return setState("missing");
    readPayment(hash).then(
      (r) => setState(r ?? "missing"),
      (e) => setState(isNotFound(e) ? "missing" : "offline"),
    );
  }, [hash]);
  return (
    <div className="gate">
      <div className="hd">
        <Logo />
        <span className="nt">Testnet</span>
      </div>
      <div className="mid">
        <div className="c pd">
          <h2 style={{ marginBottom: 14 }}>Payment receipt</h2>
          {state === "loading" && (
            <p className="mu" role="status">
              Reading the public record…
            </p>
          )}
          {state === "missing" && (
            <p className="mu">There is no Snipbond payment with this number on Stellar testnet.</p>
          )}
          {state === "offline" && <p className="mu">We could not reach the test network. Reload to try again.</p>}
          {state && typeof state === "object" && <Details {...state} />}
        </div>
        <p className="mu nte" style={{ textAlign: "center", marginTop: 18 }}>
          Read straight from the Stellar network.{" "}
          <a className="lk" href="/">
            What is Snipbond?
          </a>
        </p>
      </div>
      <p className="mu" style={{ fontSize: 13 }}>
        Runs on Stellar testnet. Tokens here have no real value.
      </p>
    </div>
  );
}
