"use client";
import { type FormEvent, useState } from "react";
import { kind, networkOf, short } from "@/lib/address";
import { type Code, CODES } from "@/lib/assets";
import { EVM, type Remote } from "@/lib/networks";
import { WALLET_NAME } from "@/wallet/session";
import { useApp } from "./app-state";
import { initials } from "./format";
import { Dialog, Icon } from "./parts";

export function Contacts() {
  const { contacts, setContacts, setModal, setPrefill, setToast, go } = useApp();
  return (
    <>
      <div className="hd">
        <h1>Contacts</h1>
        <button className="btn a" onClick={() => setModal({ kind: "contact" })}>
          <Icon k="plus" />
          New contact
        </button>
      </div>
      <div className="c" style={{ marginTop: 20 }}>
        {contacts.length ? (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th className="hm">Address</th>
                <th className="hm">Network</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {contacts.map((c, i) => (
                <tr key={c.address + c.network}>
                  <td>
                    <span className="as">
                      <span className="av">{initials(c.name)}</span>
                      <b>{c.name}</b>
                    </span>
                  </td>
                  <td className="hm mono mu">{short(c.address)}</td>
                  <td className="hm">{networkOf(c.address, c.network)}</td>
                  <td>
                    <span className="acts">
                      <button
                        className="btn"
                        onClick={() => {
                          setPrefill({ to: c.address, network: c.network ?? "", name: c.name, from: [] });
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
                          setToast(c.name + " removed");
                        }}
                      >
                        <Icon k="x" />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No contacts yet.</div>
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
  const [error, setError] = useState("");
  const evm = kind(to) === "EVM";
  const save = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError("Add a name.");
    if (!kind(to)) return setError("This is not a valid wallet address.");
    if (!networkOf(to, net)) return setError("Choose the network they use.");
    setContacts([...contacts, { name: n.slice(0, 60), address: to, network: evm ? (net as Remote) : undefined }]);
    setModal(null);
    setToast(n + " saved");
    go("contacts");
  };
  return (
    <Dialog title="New contact" onClose={() => setModal(null)}>
      <form onSubmit={save}>
        <div className="fd">
          <label htmlFor="cn">Name</label>
          <input className="in" id="cn" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="fd">
          <label htmlFor="ca">Address</label>
          <input
            className="in mono"
            id="ca"
            autoComplete="off"
            spellCheck={false}
            placeholder="Wallet address"
            value={to}
            onChange={(e) => setTo(e.target.value.trim())}
          />
          <div className="hint e" role="alert">
            {error}
          </div>
        </div>
        {evm && (
          <div className="fd">
            <label htmlFor="ce">Network they use</label>
            <select className="in" id="ce" value={net} onChange={(e) => setNet(e.target.value)}>
              <option value="">Choose</option>
              {EVM.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
        )}
        <button className="btn a l">Save contact</button>
      </form>
    </Dialog>
  );
}

/** A number box that saves when you leave it, and goes back if the number is out of range. */
function NumberBox(p: { id: string; value: number; min: number; max: number; save: (n: number) => void }) {
  const { setToast } = useApp();
  const [text, setText] = useState(String(p.value));
  const commit = () => {
    const n = Number(text.replace(",", "."));
    if (text.trim() && n >= p.min && n <= p.max) {
      if (n !== p.value) {
        p.save(n);
        setToast("Saved");
      }
    } else {
      setText(String(p.value));
      setToast("Use a number from " + p.min + " to " + p.max.toLocaleString("en-US"));
    }
  };
  return (
    <input
      className="in num"
      id={p.id}
      inputMode="decimal"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

export function SettingsScreen() {
  const { settings, setSettings, setToast, session, setModal } = useApp();
  return (
    <>
      <h1>Settings</h1>
      <div className="c set">
        <div className="rw">
          <div>
            <b>
              <label htmlFor="kp">Always keep (optional)</label>
            </b>
            <small>Leave at 0 to use all your savings. Set an amount and payments that go below it are blocked.</small>
          </div>
          <NumberBox
            id="kp"
            value={settings.keep}
            min={0}
            max={1_000_000}
            save={(keep) => setSettings({ ...settings, keep: Math.round(keep * 100) / 100 })}
          />
        </div>
        <div className="rw">
          <div>
            <b>
              <label htmlFor="sl">Price limit (%)</label>
            </b>
            <small>
              Already set for you. If the price moves more than this while you pay, the payment is cancelled.
            </small>
          </div>
          <NumberBox
            id="sl"
            value={settings.slip}
            min={0.1}
            max={5}
            save={(slip) => setSettings({ ...settings, slip: Math.round(slip * 100) / 100 })}
          />
        </div>
        <div className="rw">
          <div>
            <b>
              <label htmlFor="df">Pay from by default</label>
            </b>
            <small>You can change it for each payment.</small>
          </div>
          <select
            className="in"
            id="df"
            value={settings.from}
            onChange={(e) => {
              setSettings({ ...settings, from: e.target.value as Code | "ALL" });
              setToast("Saved");
            }}
          >
            <option value="ALL">Split evenly</option>
            {CODES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="rw">
          <div>
            <b>Network</b>
            <small>Mainnet is not available in this version.</small>
          </div>
          <span className="nt">Testnet</span>
        </div>
        <div className="rw">
          <div>
            <b>{WALLET_NAME[session!.kind]}</b>
            <small className="mono">{short(session!.address)}</small>
          </div>
          <button className="btn" onClick={() => setModal({ kind: "disconnect" })}>
            Disconnect
          </button>
        </div>
      </div>
    </>
  );
}

export function DisconnectDialog() {
  const { session, setSession, setModal, go } = useApp();
  const test = session?.kind === "test";
  return (
    <Dialog title="Disconnect" onClose={() => setModal(null)}>
      <p className="mu why">
        {test
          ? "The key to this test account is only in this browser. Disconnecting deletes it, and the test bonds inside cannot be reached again."
          : "Your bonds stay in your wallet. You can connect again at any time."}
      </p>
      <button
        className="btn a l"
        onClick={() => {
          setModal(null);
          go("");
          setSession(null);
        }}
      >
        {test ? "Delete test account" : "Disconnect"}
      </button>
    </Dialog>
  );
}
