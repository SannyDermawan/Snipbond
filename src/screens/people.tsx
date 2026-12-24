"use client";
import { type FormEvent, useState } from "react";
import { kind, networkOf, short } from "@/lib/address";
import { CODES, type Source } from "@/lib/assets";
import { EVM, type Remote } from "@/lib/networks";
import { WALLET_NAME } from "@/wallet/session";
import { store } from "@/wallet/store";
import { useApp } from "./app-state";
import { cents, initials, nameOfBond } from "./format";
import { Dialog, Icon, useClose } from "./parts";

export function Contacts() {
  const { contacts, setContacts, setModal, setPrefill, setToast, go } = useApp();
  return (
    <>
      {contacts.length > 0 && (
        <ul className="card list people">
          {contacts.map((c, i) => (
            <li key={c.address + c.network}>
              <span className="face">{initials(c.name)}</span>
              <span className="who">
                <b>{c.name}</b>
                <small>
                  {short(c.address)}, on {networkOf(c.address, c.network)}
                </small>
              </span>
              <button
                className="x bare"
                aria-label={"Remove " + c.name}
                onClick={() => {
                  setContacts(contacts.filter((_, j) => j !== i));
                  setToast(c.name + " removed", () => setContacts(contacts));
                }}
              >
                <Icon k="x" />
              </button>
              <button
                className="btn a s"
                aria-label={"Pay " + c.name}
                onClick={() => {
                  setPrefill({ to: c.address, network: c.network ?? "", from: [] });
                  go("pay");
                }}
              >
                Pay
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className={contacts.length ? "btn w" : "btn a"} onClick={() => setModal({ kind: "contact" })}>
        <Icon k="add" />
        Add a contact
      </button>
      <p className="fine out">
        Save someone&apos;s address once, and you never have to paste it again. Contacts are saved in this browser only.
      </p>
    </>
  );
}

export function ContactDialog({ address = "", network = "", known = "" }: { address?: string; network?: string; known?: string }) {
  const { contacts, setContacts, setModal, setToast, go } = useApp();
  const [name, setName] = useState(known);
  const [to, setTo] = useState(address);
  const [net, setNet] = useState(network);
  const [error, setError] = useState<{ at: "name" | "to" | "net"; text: string } | null>(null);
  const evm = kind(to) === "EVM";
  const save = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    const fail = (at: "name" | "to" | "net", text: string, id: string) => {
      setError({ at, text });
      document.getElementById(id)?.focus();
    };
    if (!n) return fail("name", "Type a name you will recognise.", "cn");
    if (!kind(to)) return fail("to", "That is not a complete wallet address. Copy all of it and paste it again.", "ca");
    if (!networkOf(to, net)) return fail("net", "Choose the network they use.", "ce");
    setContacts([...contacts, { name: n.slice(0, 60), address: to, network: evm ? (net as Remote) : undefined }]);
    setModal(null);
    setToast(n + " saved");
    go("contacts");
  };
  const wrong = (at: string) =>
    error?.at === at && (
      <div className="say bad" role="alert">
        {error.text}
      </div>
    );
  return (
    <Dialog title="Add a contact" onClose={() => setModal(null)}>
      <form onSubmit={save} noValidate>
        <div className="field">
          <label htmlFor="cn">Name</label>
          <input className="in" id="cn" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          {wrong("name")}
        </div>
        <div className="field">
          <label htmlFor="ca">Wallet address</label>
          <input
            className="in addr"
            id="ca"
            autoComplete="off"
            spellCheck={false}
            value={to}
            onChange={(e) => setTo(e.target.value.trim())}
          />
          {wrong("to")}
        </div>
        {evm && (
          <div className="field">
            <label htmlFor="ce">Network they use</label>
            <select className="in" id="ce" value={net} onChange={(e) => setNet(e.target.value)}>
              <option value="">Choose one</option>
              {EVM.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            {wrong("net")}
          </div>
        )}
        <button className="btn a">Save contact</button>
      </form>
    </Dialog>
  );
}

const LIMITS = [0.1, 0.5, 1, 3, 5];

export function SettingsScreen() {
  const { settings, setSettings, setToast, session, setModal, theme, setTheme } = useApp();
  const [keep, setKeep] = useState(settings.keep ? String(settings.keep) : "");
  const [bad, setBad] = useState(false);
  const save = (s: Partial<typeof settings>) => {
    setSettings({ ...settings, ...s });
    setToast("Saved");
  };
  const saveKeep = () => {
    const n = keep.trim() ? Number(keep.replace(",", ".")) : 0;
    const ok = n >= 0 && n <= 1_000_000;
    setBad(!ok);
    if (ok && n !== settings.keep) save({ keep: Math.round(n * 100) / 100 });
  };
  const test = session!.kind === "test";
  return (
    <>
      <section className="card">
        <h2>Theme</h2>
        <div className="themes" role="group" aria-label="Theme">
          {(["light", "dark"] as const).map((t) => (
            <button key={t} aria-pressed={t === theme} onClick={() => setTheme(t)}>
              <span className={"mini " + t} aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
              <span className="radio" aria-hidden="true" />
              {t === "light" ? "Light" : "Dark"}
            </button>
          ))}
        </div>
      </section>
      <section className="card rowset">
        <h2>When you pay</h2>
        <label>
          <span>Never spend my last</span>
          <span className="value">
            $
            <span className="fit" data-v={keep || "0"}>
              <input
                inputMode="decimal"
                placeholder="0"
                size={1}
                value={keep}
                aria-invalid={bad}
                aria-describedby="kh"
                onChange={(e) => setKeep(e.target.value)}
                onBlur={saveKeep}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
            </span>
            <Icon k="edit" />
          </span>
        </label>
        <div className={bad ? "say bad" : "say"} id="kh" role="status">
          {bad
            ? "Type an amount from 0 to 1,000,000."
            : settings.keep
              ? `Payments that would leave you with less than ${cents(settings.keep * 100)} are stopped.`
              : ""}
        </div>
        <label>
          <span>Cancel if a price moves</span>
          <select value={settings.slip} onChange={(e) => save({ slip: Number(e.target.value) })}>
            {[...new Set([...LIMITS, settings.slip])].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Start from</span>
          <select value={settings.from} onChange={(e) => save({ from: e.target.value as Source | "ALL" })}>
            <option value="ALL">All bonds, evenly</option>
            {CODES.map((c) => (
              <option key={c} value={c}>
                {nameOfBond(c)}
              </option>
            ))}
          </select>
        </label>
      </section>
      <section className="card">
        <h2>{test ? "This test account" : WALLET_NAME[session!.kind]}</h2>
        {test ? (
          <>
            <p className="fine">
              Its key is saved in this browser only. Save a backup if you want to keep it.
            </p>
            <div className="pair wider">
              <button className="btn" onClick={() => setModal({ kind: "backup" })}>
                Save a backup
              </button>
              <button className="btn danger" aria-label="Delete account" onClick={() => setModal({ kind: "delete" })}>
                Delete
              </button>
            </div>
          </>
        ) : (
          <p className="fine">Your keys are in your wallet. Snipbond never sees them.</p>
        )}
      </section>
      <p className="fine out">
        Snipbond runs on Stellar testnet. This version cannot use the real network, so no real money can move.
      </p>
    </>
  );
}

function backup(address: string, secret: string) {
  const text = [
    "Snipbond test account",
    "",
    `Address: ${address}`,
    `Secret key: ${secret}`,
    "",
    "This account is on Stellar testnet and holds test tokens with no value.",
    "To open it again, import the secret key into a Stellar wallet such as Varial, set to testnet.",
  ].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = `snipbond-test-account-${address.slice(-4)}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function BackupDialog() {
  const { session, setModal, setToast } = useApp();
  return (
    <Dialog title="Save a backup" onClose={() => setModal(null)}>
      <p className="lead">
        The file holds the secret key to this test account. Whoever has it controls the account, so keep it to yourself.
        You can open the account again by importing the key into a Stellar wallet such as Varial.
      </p>
      <button
        className="btn a"
        onClick={() => {
          backup(session!.address, session!.secret!);
          setModal(null);
          setToast("Backup saved to your downloads");
        }}
      >
        Download backup
      </button>
    </Dialog>
  );
}

const Keep = () => (
  <button className="btn a" onClick={useClose()}>
    Keep it
  </button>
);
export function DeleteDialog() {
  const { session, setSession, setModal, setToast } = useApp();
  const { address, secret } = session!;
  return (
    <Dialog title="Delete this test account?" onClose={() => setModal(null)}>
      <p className="lead">
        This removes its key from this browser. Without a backup, nobody can reach the test bonds inside again. To only
        change wallets, use Switch wallet instead.
      </p>
      <div className="stack">
        <Keep />
        <button className="btn" onClick={() => backup(address, secret!)}>
          Download backup first
        </button>
        <button
          className="btn danger"
          onClick={() => {
            store.deleteAccount(address);
            history.replaceState(null, "", "/app");
            setSession(null);
            setToast("Account deleted");
          }}
        >
          Delete account
        </button>
      </div>
    </Dialog>
  );
}
