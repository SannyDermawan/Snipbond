"use client";
import { type FormEvent, useState } from "react";
import { type Code, PUBLIC_MARKET } from "@/lib/assets";
import type { Entry } from "@/lib/history";
import { parseCents } from "@/lib/money";
import { REMOTE, type Remote } from "@/lib/networks";
import { maxAdd } from "@/lib/quotes";
import { explorerTx, isNotFound } from "@/lib/stellar";
import { type AddStep, addTestBonds, WALLET_NAME } from "@/wallet/session";
import { isIn, nameOf, recipientOf, useArrival, valueOf } from "./activity";
import { useApp, useData } from "./app-state";
import { cents, qty, usd, when } from "./format";
import { sentence } from "./gate";
import { Dialog, Out, Rows } from "./parts";

export function AddDialog({ code }: { code: Code | "ALL" }) {
  const { session, setModal, setToast, refresh } = useApp();
  const { quotes } = useData();
  const own = session!.kind !== "test";
  const wallet = WALLET_NAME[session!.kind];
  const target = own ? wallet + " wallet" : "test account";
  const all = code === "ALL";
  const max = all ? 0 : maxAdd(quotes)[code];
  const [text, setText] = useState((Math.min(max, 10_000) / 100).toString());
  const [step, setStep] = useState<AddStep | null>(null);
  const [error, setError] = useState("");
  const [proof, setProof] = useState("");
  const empty = !all && max < 1;

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const amount = parseCents(text.replace(",", ".").trim());
    if (!all && (amount < 1 || amount > max)) return setError("Enter between $0.01 and " + cents(max) + ".");
    setError("");
    try {
      setStep("send");
      const { hash } = await addTestBonds(session!, PUBLIC_MARKET, code, amount, setStep);
      await refresh();
      setProof(hash);
      setToast((all ? "Test bonds" : cents(amount) + " of " + code) + " added to your " + target);
    } catch (x) {
      setError(isNotFound(x) ? "Your account is not open on testnet yet. Please try again." : sentence(x));
    }
    setStep(null);
  };
  const title = all ? "Add test bonds" : "Add " + code;
  if (proof)
    return (
      <Dialog title="Added" onClose={() => setModal(null)} key="done">
        <p className="mu why">
          {all ? "Five kinds of test bonds are" : "Your test bonds are"} in your {target} now.
        </p>
        <Rows
          rows={[
            [
              "Transaction",
              <Out key="t" href={explorerTx(proof)}>
                View on Stellar
              </Out>,
            ],
          ]}
        />
        <button className="btn a l" style={{ marginTop: 16 }} onClick={() => setModal(null)}>
          Done
        </button>
      </Dialog>
    );
  return (
    <Dialog title={title} onClose={() => setModal(null)} lock={!!step} key="add">
      <form onSubmit={add}>
        <p className="mu why">
          You need bonds before you can try a payment. These are free test bonds, so there is nothing to buy.
        </p>
        {!all && (
          <div className="fd">
            <label htmlFor="aa">Amount in dollars</label>
            <div className={error ? "amt bad" : "amt"}>
              <input
                id="aa"
                inputMode="decimal"
                value={text}
                disabled={!!step || empty}
                autoComplete="off"
                onChange={(e) => {
                  setText(e.target.value);
                  setError("");
                }}
              />
              <b>USD</b>
            </div>
            <div className={error || empty ? "hint e" : "hint"} role="status">
              {empty
                ? code + " is out of stock right now. Bonds come back as people pay with them."
                : error || "Up to " + cents(max) + " right now. Test bonds have no real value."}
            </div>
          </div>
        )}
        {all && error && (
          <p className="hint e" role="alert">
            {error}
          </p>
        )}
        <dl className="wh">
          <div>
            <dt>Goes to</dt>
            <dd>Your {target}</dd>
          </div>
          <div>
            <dt>Network</dt>
            <dd>Stellar testnet</dd>
          </div>
        </dl>
        <button className="btn a l" disabled={!!step || empty}>
          {!step
            ? "Add test bonds"
            : step === "activate"
              ? "Opening your account…"
              : step === "approve" && own
                ? "Waiting for " + wallet + "…"
                : "Adding…"}
        </button>
        <p className="mu ft2">
          {own
            ? wallet + " will ask you to approve, so your wallet can receive " + (all ? "these bonds." : "this bond.")
            : "They arrive in this account. No approval needed."}
        </p>
      </form>
    </Dialog>
  );
}

export function EntryDialog({ entry }: { entry: Entry }) {
  const { contacts, setModal, setPrefill, go } = useApp();
  const { holdings } = useData();
  const arrival = useArrival(entry);
  const { kind, network, sold, hash, saleHash } = entry;
  const to = recipientOf(entry);
  const remote = network === "Stellar" ? null : (network as Remote);
  return (
    <Dialog
      title={kind === "add" ? "Added" : kind === "receive" ? "Received" : "Payment"}
      onClose={() => setModal(null)}
    >
      <div className="big num">{(isIn(entry) ? "+" : "-") + usd(valueOf(entry, holdings))}</div>
      <p className="mu" style={{ margin: "4px 0 14px" }}>
        {nameOf(entry, contacts)}, {when(entry.at)}
        {kind === "pay" && <span className="mono full">{to}</span>}
      </p>
      <Rows
        rows={[
          ["Status", arrival.text],
          ...(sold.length
            ? ([
                [
                  isIn(entry) ? "Bonds" : "Sold",
                  sold.map((s) => (
                    <span key={s.code} style={{ display: "block" }}>
                      {qty(Number(s.amount))} {s.code}
                    </span>
                  )),
                ],
              ] as [string, React.ReactNode][])
            : []),
          ["Network", remote ? REMOTE[remote].label : "Stellar"],
          ...(saleHash
            ? ([
                [
                  "Sale",
                  <Out key="s" href={explorerTx(saleHash)}>
                    View on Stellar
                  </Out>,
                ],
              ] as [string, React.ReactNode][])
            : []),
          [
            "Transaction",
            kind === "pay" ? (
              <a key="r" className="lk" href={"/r/" + hash} target="_blank">
                View receipt
              </a>
            ) : (
              <Out key="r" href={explorerTx(hash)}>
                View on Stellar
              </Out>
            ),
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
      {kind === "unsent" && (
        <p className="mu ft2">
          The bonds are sold and the dollars are in your wallet as USDC. Home shows Continue sending in the browser that
          started it.
        </p>
      )}
      {kind === "pay" && (
        <button
          className="btn l"
          style={{ marginTop: 14 }}
          onClick={() => {
            const everything = sold.length === holdings.filter((h) => h.cents).length;
            setPrefill({ to, network: remote ?? "", name: "", from: everything ? [] : sold.map((s) => s.code) });
            setModal(null);
            go("pay");
          }}
        >
          Pay again
        </button>
      )}
    </Dialog>
  );
}
