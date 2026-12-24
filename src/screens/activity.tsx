"use client";
import { useEffect, useMemo, useState } from "react";
import { base58Encode, short } from "@/lib/address";
import { TEST_WALLET } from "@/lib/assets";
import { transferStatus } from "@/lib/circle";
import { heldIdOf, heldStory } from "@/lib/held";
import type { Entry } from "@/lib/history";
import { usdFromRate } from "@/lib/money";
import type { Holding, Quotes } from "@/lib/quotes";
import { type Contact, store } from "@/wallet/store";
import { useApp, useData } from "./app-state";
import { clock, dayOf, initials, nameOfBond, qty, usd } from "./format";
import { Flag, Icon } from "./parts";

/** The recipient's address in the form their network uses. */
export function recipientOf(e: Entry): string {
  if (!e.remote) return e.to ?? "";
  if (e.network !== "Solana") return "0x" + e.remote.slice(24);
  const bytes = Uint8Array.from(e.remote.match(/../g) ?? [], (x) => parseInt(x, 16));
  return base58Encode(bytes);
}
const same = (a: string, b: string) => (a.startsWith("0x") ? a.toLowerCase() === b.toLowerCase() : a === b);

export function nameOf(e: Entry, contacts: Contact[]): string {
  if (e.kind === "add") return e.sold.length === 1 ? nameOfBond(e.sold[0].code) + " added" : "Free test bonds added";
  if (e.kind === "unsent") return "Sold, not sent yet";
  if (e.kind === "back") return "Payment taken back";
  const address = e.kind === "receive" ? (e.from ?? "") : recipientOf(e);
  const known = contacts.find((c) => same(c.address, address))?.name;
  return known ?? (address === TEST_WALLET ? "Snipbond's test wallet" : short(address));
}
/** Dollars for a line. Bonds and XLM are valued at today's test price, because the ledger does not state dollars. */
export function valueOf(e: Entry, holdings: Holding[], quotes?: Quotes): number {
  if (e.usd) return Number(e.usd);
  if (e.xlm) return quotes?.xlm ? Number(e.xlm) / (Number(quotes.xlm.rate.n) / Number(quotes.xlm.rate.d)) : 0;
  return e.sold.reduce((t, s) => {
    const rate = holdings.find((h) => h.code === s.code)?.rate;
    return t + (rate ? Number(s.amount) * usdFromRate(rate) : 0);
  }, 0);
}
export const isIn = (e: Entry) => e.kind === "add" || e.kind === "receive" || e.kind === "back";
/** What reached the other side, with its real currency. */
export const delivered = (e: Entry) =>
  e.xlm ? `${qty(Number(e.xlm))} XLM` : e.usd ? `${Number(e.usd).toFixed(2)} USDC` : "";

export type Arrival = { text: string; tx?: string; id?: string; waiting?: boolean };
/**
 * Payments on Stellar are final at once. For other networks, ask Circle until the money has arrived.
 * For USDC kept in someone's name, ask Stellar whether they collected it.
 */
export function useArrival(e: Entry): Arrival {
  const slow = e.network !== "Stellar" || !!e.heldBy;
  const [state, setState] = useState<Arrival>({ text: e.kind === "unsent" ? "Not sent" : slow ? "Checking…" : "Completed" });
  useEffect(() => {
    if (!slow) return;
    let live = true;
    let timer = 0;
    const known = store.arrival(e.hash);
    if (known) {
      setState({ text: "Completed", tx: known });
      return;
    }
    const kept = async () => {
      const id = await heldIdOf(e.heldBy!);
      if (!id) return;
      const { takenBy, tx } = await heldStory(id);
      if (!live) return;
      if (!takenBy) setState({ text: "Waiting for them to collect", id, waiting: true });
      else setState({ text: takenBy === e.to ? "Collected" : "Taken back", id, tx });
    };
    const ask = async () => {
      const r = await transferStatus(e.hash).catch(() => null);
      if (!live) return;
      if (r?.state === "done") {
        store.setArrival(e.hash, r.destinationTx!);
        setState({ text: "Completed", tx: r.destinationTx });
        return;
      }
      const late = Date.now() - Date.parse(e.at) > 5 * 60_000;
      setState({ text: r?.state === "failed" ? "Delayed" : late ? "Circle is running late" : "On its way" });
      timer = window.setTimeout(ask, 6000);
    };
    if (e.heldBy) void kept().catch(() => live && setState({ text: "Could not check" }));
    else void ask();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [e.hash, e.heldBy, e.to, e.at, slow]);
  return state;
}

export function EntryRow({ entry }: { entry: Entry }) {
  const { contacts, setModal } = useApp();
  const { holdings, quotes } = useData();
  const arrival = useArrival(entry);
  const name = nameOf(entry, contacts);
  const done = arrival.text === "Completed" || arrival.text === "Checking…";
  const what =
    entry.kind === "pay"
      ? (entry.xlm ? "XLM on " : "USDC on ") + entry.network
      : entry.kind === "receive"
        ? "You received this"
        : "";
  return (
    <li>
      <button onClick={() => setModal({ kind: "entry", entry })}>
        {entry.kind === "add" ? (
          entry.sold.length === 1 ? (
            <Flag code={entry.sold[0].code} />
          ) : (
            <span className="face">
              <Icon k="savings" />
            </span>
          )
        ) : (
          <span className="face">{/^[G0-9]/.test(name) ? <Icon k="wallet" /> : initials(name)}</span>
        )}
        <span className="who">
          <b>{name}</b>
          <small>{[clock(entry.at), done ? what : arrival.text].filter(Boolean).join(", ")}</small>
        </span>
        <span className={isIn(entry) ? "sum in" : "sum"}>
          {(isIn(entry) ? "+" : "-") + usd(valueOf(entry, holdings, quotes))}
        </span>
      </button>
    </li>
  );
}

const quote = (v: string) => {
  // A leading = + - or @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(v) ? "'" + v : v;
  return '"' + safe.replace(/"/g, '""') + '"';
};
export function toCsv(entries: Entry[], contacts: Contact[], holdings: Holding[], quotes?: Quotes): string {
  const head = "Name,Date,Type,USD,Delivered,Asset,Sold,Network,Address,Transaction";
  const lines = entries.map((e) =>
    [
      nameOf(e, contacts),
      e.at,
      e.kind,
      valueOf(e, holdings, quotes).toFixed(2),
      delivered(e),
      e.sold.map((s) => s.code).join(" + "),
      isIn(e) ? "" : e.sold.map((s) => s.amount).join(" + "),
      e.network,
      e.kind === "pay" ? recipientOf(e) : "",
      e.hash,
    ]
      .map(quote)
      .join(","),
  );
  return [head, ...lines].join("\n");
}

export function Activity() {
  const { contacts, setModal } = useApp();
  const { history, holdings, quotes } = useData();
  const [filter, setFilter] = useState("");
  const rows = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return history.filter((e) =>
      [nameOf(e, contacts), e.network, delivered(e), ...e.sold.map((s) => s.code + " " + nameOfBond(s.code))]
        .join(" ")
        .toLowerCase()
        .includes(f),
    );
  }, [history, contacts, filter]);
  const days = useMemo(() => {
    const out: [string, Entry[]][] = [];
    for (const e of rows) {
      const day = dayOf(e.at);
      if (out.at(-1)?.[0] === day) out.at(-1)![1].push(e);
      else out.push([day, [e]]);
    }
    return out;
  }, [rows]);
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([toCsv(rows, contacts, holdings, quotes)], { type: "text/csv" }));
    a.download = "snipbond-activity.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <>
      <div className="band slim">
        <div className="w">
          <h1>Activity</h1>
          <p>Everything here is read from Stellar itself, so it is the same on any device.</p>
        </div>
      </div>
      <div className="w page narrow">
        {history.length > 0 && (
          <div className="tools">
            <input
              className="in"
              type="search"
              placeholder="Find a name, network or bond"
              aria-label="Search activity"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <button className="btn" onClick={download}>
              Download as CSV
            </button>
          </div>
        )}
        {days.map(([day, entries]) => (
          <section key={day}>
            <h2>{day}</h2>
            <ul className="list" data-days>
              {entries.map((e) => (
                <EntryRow key={e.hash} entry={e} />
              ))}
            </ul>
          </section>
        ))}
        {!history.length && (
          <div className="none">
            <p>Nothing has happened yet. Your first step is to get some test bonds.</p>
            <button className="btn a" onClick={() => setModal({ kind: "add", code: "ALL" })}>
              Get free test bonds
            </button>
          </div>
        )}
        {history.length > 0 && !rows.length && (
          <div className="none">
            <p>Nothing matches “{filter}”.</p>
            <button className="btn" onClick={() => setFilter("")}>
              Show everything
            </button>
          </div>
        )}
      </div>
    </>
  );
}
