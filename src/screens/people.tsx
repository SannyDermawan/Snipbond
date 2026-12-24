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
      <div className="band slim">
        <div className="w">
          <h1>Contacts</h1>
          <p>People you pay. They are saved in this browser only.</p>
        </div>
      </div>
      <div className="w page narrow">
        {contacts.length > 0 ? (
          <>
            <ul className="list">
              {contacts.map((c, i) => (
                <li key={c.address + c.network}>
                  <span className="face">{initials(c.name)}</span>
                  <span className="who">
                    <b>{c.name}</b>
                    <small>
                      {networkOf(c.address, c.network)}, {short(c.address)}
                    </small>
                  </span>
                  <button
                    className="btn"
                    aria-label={"Pay " + c.name}
                    onClick={() => {
                      setPrefill({ to: c.address, network: c.network ?? "", from: [] });
                      go("pay");
                    }}
                  >
                    Pay
                  </button>
                  <button
                    className="x"
                    aria-label={"Remove " + c.name}
                    onClick={() => {
                      setContacts(contacts.filter((_, j) => j !== i));
                      setToast(c.name + " removed", () => setContacts(contacts));
                    }}
                  >
                    <Icon k="x" />
                  </button>
                </li>
              ))}
            </ul>
            <button className="btn a" onClick={() => setModal({ kind: "contact" })}>
              Add a contact
            </button>
          </>
        ) : (
          <div className="none">
            <p>Save someone&apos;s address once, and you never have to paste it again.</p>
            <button className="btn a" onClick={() => setModal({ kind: "contact" })}>
              Add a contact
            </button>
          </div>
        )}
      </div>
    </>
  );
}

export function ContactDialog({ address = "", network = "" }: { address?: string; network?: string }) {
  const { contacts, setContacts, setModal, setToast, go } = useApp();
  const [name, setName] = useState("");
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
        <button className="btn a l">Save contact</button>
      </form>
    </Dialog>
  );
}

const LIMITS = [
  [0.1, "0.1%, cancels easily"],
  [0.5, "0.5%, right for most people"],
  [1, "1%"],
  [3, "3%"],
  [5, "5%, rarely cancels"],
] as const;

export function SettingsScreen() {
  const { settings, setSettings, setToast, session, setModal } = useApp();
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
      <div className="band slim">
        <div className="w">
          <h1>Settings</h1>
          <p>Everything works without changing anything here.</p>
        </div>
      </div>
      <div className="w page narrow settings">
        <section>
          <h2>When you pay</h2>
          <div className="field">
            <label htmlFor="kp">Savings you never want to spend</label>
            <div className="in money">
              <span>$</span>
              <input
                id="kp"
                inputMode="decimal"
                placeholder="0"
                value={keep}
                aria-invalid={bad}
                aria-describedby="kh"
                onChange={(e) => setKeep(e.target.value)}
                onBlur={saveKeep}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
            </div>
            <div className={bad ? "say bad" : "say"} id="kh" role="status">
              {bad
                ? "Type an amount from 0 to 1,000,000."
                : settings.keep
                  ? `Payments that would leave you with less than ${cents(settings.keep * 100)} are stopped.`
                  : "Leave it empty and you can spend everything."}
            </div>
          </div>
          <div className="field">
            <label htmlFor="sl">Cancel if a price moves more than</label>
            <select className="in" id="sl" value={settings.slip} onChange={(e) => save({ slip: Number(e.target.value) })}>
              {!LIMITS.some(([n]) => n === settings.slip) && <option value={settings.slip}>{settings.slip}%</option>}
              {LIMITS.map(([n, text]) => (
                <option key={n} value={n}>
                  {text}
                </option>
              ))}
            </select>
            <div className="say">Bond prices move while you are paying. Past this limit nothing is sold.</div>
          </div>
          <div className="field">
            <label htmlFor="df">Start each payment from</label>
            <select
              className="in"
              id="df"
              value={settings.from}
              onChange={(e) => save({ from: e.target.value as Source | "ALL" })}
            >
              <option value="ALL">All my bonds, in equal parts</option>
              {CODES.map((c) => (
                <option key={c} value={c}>
                  {nameOfBond(c)}
                </option>
              ))}
            </select>
          </div>
        </section>
        <section>
          <h2>{test ? "This test account" : WALLET_NAME[session!.kind]}</h2>
          <p className="addr">{session!.address}</p>
          {test ? (
            <>
              <p>Its key is saved in this browser and nowhere else. If you clear your browser data, the account is gone.</p>
              <div className="does">
                <button className="btn" onClick={() => setModal({ kind: "backup" })}>
                  Save a backup
                </button>
                <button className="btn danger" onClick={() => setModal({ kind: "delete" })}>
                  Delete account
                </button>
              </div>
            </>
          ) : (
            <p>Your keys are in your wallet. Snipbond never sees them.</p>
          )}
        </section>
        <section>
          <h2>Network</h2>
          <p>Stellar testnet. This version cannot use the real network, so no real money can move.</p>
        </section>
      </div>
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
        className="btn a l"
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
  <button className="btn a l" onClick={useClose()}>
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
        <button className="btn l" onClick={() => backup(address, secret!)}>
          Download backup first
        </button>
        <button
          className="btn l danger"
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
