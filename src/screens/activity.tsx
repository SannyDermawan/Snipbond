"use client";
import { useEffect, useMemo, useState } from "react";
import { base58Encode, short } from "@/lib/address";
import { transferStatus } from "@/lib/circle";
import type { Entry } from "@/lib/history";
import { usdFromRate } from "@/lib/money";
import type { Holding } from "@/lib/quotes";
import type { Contact } from "@/wallet/store";
import { useApp, useData } from "./app-state";
import { initials, plural, qty, usd, when } from "./format";
import { Icon } from "./parts";

/** The recipient's address in the form their network uses. */
export function recipientOf(e: Entry): string {
  if (!e.remote) return e.to ?? "";
  if (e.network !== "Solana") return "0x" + e.remote.slice(24);
  const bytes = Uint8Array.from(e.remote.match(/../g) ?? [], (x) => parseInt(x, 16));
  return base58Encode(bytes);
}
const same = (a: string, b: string) => (a.startsWith("0x") ? a.toLowerCase() === b.toLowerCase() : a === b);

export function nameOf(e: Entry, contacts: Contact[]): string {
  if (e.kind === "add") return e.sold.length === 1 ? "Added " + e.sold[0].code : "Added test bonds";
  if (e.kind === "unsent") return "Sold, not sent yet";
  const address = e.kind === "receive" ? (e.from ?? "") : recipientOf(e);
  return contacts.find((c) => same(c.address, address))?.name ?? short(address);
}
/** Dollars for a line. Added bonds are valued at today's test price. */
export function valueOf(e: Entry, holdings: Holding[]): number {
  if (e.usd) return Number(e.usd);
  return e.sold.reduce((t, s) => {
    const rate = holdings.find((h) => h.code === s.code)?.rate;
    return t + (rate ? Number(s.amount) * usdFromRate(rate) : 0);
  }, 0);
}
export const isIn = (e: Entry) => e.kind === "add" || e.kind === "receive";
export const soldText = (e: Entry) =>
  !e.sold.length || isIn(e)
    ? "–"
    : e.sold.length > 1
      ? plural(e.sold)
      : qty(Number(e.sold[0].amount)) + " " + e.sold[0].code;

function Avatar({ entry, name }: { entry: Entry; name: string }) {
  return <span className="av">{entry.kind === "add" ? <Icon k="plus" /> : initials(name)}</span>;
}

export function EntryRow({ entry }: { entry: Entry }) {
  const { contacts, setModal } = useApp();
  const { holdings } = useData();
  const name = nameOf(entry, contacts);
  return (
    <li>
      <button onClick={() => setModal({ kind: "entry", entry })}>
        <Avatar entry={entry} name={name} />
        <span className="who">
          <b>{name}</b>
          <small>{when(entry.at)}</small>
        </span>
        <span className="r">
          {(isIn(entry) ? "+" : "-") + usd(valueOf(entry, holdings))}
          <small>{entry.sold.length ? plural(entry.sold) : "USDC"}</small>
        </span>
      </button>
    </li>
  );
}

/** Payments on Stellar are final at once. For other networks, ask Circle until the money has arrived. */
export function useArrival(e: Entry) {
  const [state, setState] = useState<{ text: string; tx?: string }>({
    text: e.kind === "unsent" ? "Not sent" : e.network === "Stellar" ? "Completed" : "Checking…",
  });
  useEffect(() => {
    if (e.network === "Stellar") return;
    let live = true;
    const key = "snipbond.arrived." + e.hash;
    const known = localStorage.getItem(key);
    if (known) {
      setState({ text: "Completed", tx: known });
      return;
    }
    const ask = async () => {
      const r = await transferStatus(e.hash).catch(() => null);
      if (!live) return;
      if (r?.state === "done") {
        localStorage.setItem(key, r.destinationTx!);
        setState({ text: "Completed", tx: r.destinationTx });
        return;
      }
      const late = Date.now() - Date.parse(e.at) > 5 * 60_000;
      setState({ text: r?.state === "failed" ? "Delayed" : late ? "Circle is running late" : "On its way" });
      setTimeout(ask, 6000);
    };
    void ask();
    return () => {
      live = false;
    };
  }, [e.hash, e.network, e.at]);
  return state;
}

function Line({ entry, name }: { entry: Entry; name: string }) {
  const { setModal } = useApp();
  const { holdings } = useData();
  const arrival = useArrival(entry);
  const show = () => setModal({ kind: "entry", entry });
  return (
    <tr style={{ cursor: "pointer" }} tabIndex={0} onClick={show} onKeyDown={(k) => k.key === "Enter" && show()}>
      <td>
        <span className="as">
          <Avatar entry={entry} name={name} />
          <span>
            <b>{name}</b>
            <small>{when(entry.at)}</small>
          </span>
        </span>
      </td>
      <td className="hm">{soldText(entry)}</td>
      <td className="hm">{entry.network}</td>
      <td>
        {(isIn(entry) ? "+" : "-") + usd(valueOf(entry, holdings))}
        <small>{arrival.text}</small>
      </td>
    </tr>
  );
}

const quote = (v: string) => {
  // A leading = + - or @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(v) ? "'" + v : v;
  return '"' + safe.replace(/"/g, '""') + '"';
};
export function toCsv(entries: Entry[], contacts: Contact[], holdings: Holding[]): string {
  const head = "Name,Date,Type,USD,Asset,Sold,Network,Address,Transaction";
  const lines = entries.map((e) =>
    [
      nameOf(e, contacts),
      e.at,
      e.kind,
      valueOf(e, holdings).toFixed(2),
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
  const { contacts } = useApp();
  const { history, holdings } = useData();
  const [filter, setFilter] = useState("");
  const rows = useMemo(() => {
    const f = filter.toLowerCase();
    return history
      .map((entry) => ({ entry, name: nameOf(entry, contacts) }))
      .filter(({ entry, name }) =>
        [name, entry.network, ...entry.sold.map((s) => s.code)].join(" ").toLowerCase().includes(f),
      );
  }, [history, contacts, filter]);
  const download = () => {
    const csv = toCsv(
      rows.map((r) => r.entry),
      contacts,
      holdings,
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "snipbond-activity.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <>
      <h1>Activity</h1>
      <div className="fl">
        <input
          className="in"
          placeholder="Search name or asset"
          aria-label="Search activity"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button className="btn" onClick={download} disabled={!rows.length}>
          Export CSV
        </button>
      </div>
      <div className="c">
        {rows.length ? (
          <table>
            <thead>
              <tr>
                <th>Details</th>
                <th className="hm">Asset sold</th>
                <th className="hm">Network</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Line key={r.entry.hash} {...r} />
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">
            {history.length ? "No matching activity." : "Nothing here yet. Your payments will show up here."}
          </div>
        )}
      </div>
    </>
  );
}
