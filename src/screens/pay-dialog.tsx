"use client";
import { type ReactNode, useState } from "react";
import type { Transaction } from "@stellar/stellar-sdk";
import { short } from "@/lib/address";
import type { Code } from "@/lib/assets";
import { transferStatus } from "@/lib/circle";
import type { Network, Remote } from "@/lib/networks";
import { buildSale, buildSend, explain, type Part, type Problem } from "@/lib/pay";
import { submit } from "@/lib/stellar";
import { FriendlyError, sign } from "@/wallet/session";
import { type Pending, store } from "@/wallet/store";
import { useApp, useData } from "./app-state";
import { cents, plural, units } from "./format";
import { Dialog, Rows } from "./parts";

export type Order = {
  to: string;
  network: Network;
  name?: string;
  cents: number;
  fee: number;
  parts: Part[];
  /** Bonds the sender picked. Empty means an even split across all of them. */
  chosen: Code[];
};
type Step =
  | { at: "review" }
  | { at: "running"; labels: string[]; now: number }
  | { at: "done"; hash: string; arrived: boolean }
  | { at: "failed"; problem: Problem; pending?: Pending };

const problemOf = (e: unknown, parts: Part[] = []): Problem =>
  e instanceof FriendlyError ? { title: e.title, text: e.message + " Nothing was sold." } : explain(e, parts);

function Steps({ labels, now }: { labels: string[]; now: number }) {
  return (
    <ul className="sp" role="status">
      {labels.map((s, i) => (
        <li key={s} className={i < now ? "ok" : i === now ? "on" : ""}>
          <i>{i < now ? "✓" : i + 1}</i>
          {s}
        </li>
      ))}
    </ul>
  );
}

/** Waits for Circle to deliver, for up to about a minute and a half. */
async function waitForArrival(hash: string) {
  const end = Date.now() + 90_000;
  while (Date.now() < end) {
    const s = await transferStatus(hash).catch(() => null);
    if (s?.state === "done") {
      localStorage.setItem("snipbond.arrived." + hash, s.destinationTx!);
      return true;
    }
    if (s?.state === "failed") return false;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return false;
}

/** Signs and sends one transaction, moving the step list along. */
function useSender() {
  const { session } = useApp();
  return async (tx: Transaction, onSigned: () => void) => {
    const signed = await sign(session!, tx);
    onSigned();
    return submit(signed);
  };
}

export function PayDialog({
  order,
  onClose,
  onWithout,
}: {
  order: Order;
  onClose: () => void;
  onWithout: (c: Code) => void;
}) {
  const { session, contacts, refresh, setModal, go, reloadPending } = useApp();
  const { market, holdings } = useData();
  const [step, setStep] = useState<Step>({ at: "review" });
  // What was on screen when the payment was reviewed, before the balances change.
  const [left] = useState(() => holdings.reduce((t, h) => t + h.cents, 0) - order.cents - order.fee);
  const send = useSender();
  const { to, network, parts } = order;
  const who = order.name ?? short(to);
  const wallet = session!.kind === "test" ? "with your test account" : "in your wallet";
  const remote = network !== "Stellar";

  const run = async () => {
    const labels = remote
      ? [
          "Approve the sale " + wallet,
          "Selling " + plural(parts),
          "Approve the transfer " + wallet,
          "Sending to " + network + " through Circle",
        ]
      : ["Approve " + wallet, "Selling and paying on Stellar"];
    const show = (now: number) => setStep({ at: "running", labels, now });
    let sold: Pending | undefined;
    try {
      show(0);
      const me = session!.address;
      const sale = await buildSale(market, me, parts, remote ? me : to);
      let hash = await send(sale, () => show(1));
      let arrived = true;
      if (remote) {
        sold = { sale: hash, from: me, to, network: network as Remote, cents: order.cents, fee: order.fee };
        store.addPending(sold);
        show(2);
        hash = await send(await buildSend(me, to, network as Remote, order.cents, order.fee), () => show(3));
        store.removePending(sold.sale);
        sold = undefined;
        arrived = await waitForArrival(hash);
      }
      setStep({ at: "done", hash, arrived });
    } catch (e) {
      const problem = sold
        ? {
            title: "The transfer did not start",
            text: "Your bonds are sold and the dollars are safe in your wallet as USDC. You can send them now or later from Home.",
          }
        : problemOf(e, parts);
      setStep({ at: "failed", problem, pending: sold });
    }
    reloadPending();
    void refresh();
  };

  const leave = () => {
    onClose();
    go("home");
  };

  if (step.at === "running")
    return (
      <Dialog title={"Paying " + cents(order.cents)} onClose={onClose} lock key="run">
        <Steps labels={step.labels} now={step.now} />
        <p className="mu">Keep this window open.</p>
      </Dialog>
    );
  if (step.at === "done")
    return (
      <Dialog title={step.arrived ? "Payment sent" : "Payment on its way"} onClose={leave} key="done">
        <div className="big num">{cents(order.cents)}</div>
        <p className="mu" style={{ margin: "4px 0 14px" }}>
          {step.arrived
            ? who + " received " + (order.cents / 100).toFixed(2) + " USDC on " + network
            : "Circle is taking longer than usual. The money has left your wallet and will reach " +
              who +
              ". Activity shows when it lands."}
        </p>
        <Rows
          rows={[
            ["Sold", <Sold key="s" parts={parts} />],
            ["Left in savings", cents(left)],
            [
              "Transaction",
              <a key="t" className="lk" href={"/r/" + step.hash} target="_blank">
                View receipt
              </a>,
            ],
          ]}
        />
        <div style={{ display: "grid", gap: 9, marginTop: 16 }}>
          <button className="btn a l" onClick={leave}>
            Done
          </button>
          {!contacts.some((c) => c.address === to) && (
            <button
              className="btn l"
              onClick={() => {
                leave();
                setModal({ kind: "contact", address: to, network: remote ? network : "" });
              }}
            >
              Save contact
            </button>
          )}
        </div>
      </Dialog>
    );
  if (step.at === "failed") {
    const { problem, pending } = step;
    const others = parts.length > 1;
    return (
      <Dialog title={problem.title} onClose={pending ? leave : onClose} key="fail">
        <p className="mu why" role="alert">
          {problem.text}
        </p>
        <div style={{ display: "grid", gap: 9 }}>
          {pending ? (
            <button
              className="btn a l"
              onClick={() => {
                leave();
                setModal({ kind: "continue", pending });
              }}
            >
              Continue sending
            </button>
          ) : (
            <button className="btn a l" onClick={onClose}>
              Review again
            </button>
          )}
          {!pending && problem.code && others && (
            <button className="btn l" onClick={() => onWithout(problem.code!)}>
              Pay without {problem.code}
            </button>
          )}
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog title="Review payment" onClose={onClose} key="review">
      <div className="big num">{cents(order.cents)}</div>
      <p className="mu" style={{ margin: "4px 0 14px" }}>
        to {who} on {network}
        <span className="mono full">{to}</span>
      </p>
      <table className="sl">
        <thead>
          <tr>
            <th>You sell</th>
            <th>Amount</th>
            <th>Never more than</th>
          </tr>
        </thead>
        <tbody>
          {parts.map((p) => (
            <tr key={p.code}>
              <td>{p.code}</td>
              <td>{units(p.sell)}</td>
              <td>{units(p.max)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Rows
        rows={[
          ["Network fee", remote ? cents(order.fee) : "Under $0.01"],
          [
            "Approvals",
            (remote ? "2 " : "1 ") + (session!.kind === "test" ? "by your test account" : "in your wallet"),
          ],
          ["Left in savings", cents(left)],
        ]}
      />
      <button className="btn a l" style={{ marginTop: 16 }} onClick={run}>
        Confirm and pay
      </button>
    </Dialog>
  );
}

const Sold = ({ parts }: { parts: Part[] }): ReactNode =>
  parts.map((p) => (
    <span key={p.code} style={{ display: "block" }}>
      {units(p.sell)} {p.code}
    </span>
  ));

/** Finishes a payment to another network that stopped after the bonds were sold. */
export function ContinueDialog({ pending }: { pending: Pending }) {
  const { contacts, session, setModal, refresh, reloadPending } = useApp();
  const [step, setStep] = useState<Step>({ at: "review" });
  const send = useSender();
  const close = () => setModal(null);
  const who = contacts.find((c) => c.address === pending.to)?.name ?? short(pending.to);
  const run = async () => {
    const labels = [
      "Approve the transfer " + (session!.kind === "test" ? "with your test account" : "in your wallet"),
      "Sending to " + pending.network + " through Circle",
    ];
    try {
      setStep({ at: "running", labels, now: 0 });
      const tx = await buildSend(pending.from, pending.to, pending.network, pending.cents, pending.fee);
      const hash = await send(tx, () => setStep({ at: "running", labels, now: 1 }));
      store.removePending(pending.sale);
      reloadPending();
      setStep({ at: "done", hash, arrived: await waitForArrival(hash) });
    } catch (e) {
      const { title } = problemOf(e);
      setStep({
        at: "failed",
        problem: { title, text: "The dollars are still in your wallet as USDC. Try again when you are ready." },
      });
    }
    void refresh();
  };
  if (step.at === "running")
    return (
      <Dialog title={"Sending " + cents(pending.cents)} onClose={close} lock key="run">
        <Steps labels={step.labels} now={step.now} />
        <p className="mu">Keep this window open.</p>
      </Dialog>
    );
  const done = step.at === "done" ? step : null;
  const failed = step.at === "failed" ? step.problem : null;
  return (
    <Dialog
      title={done ? (done.arrived ? "Payment sent" : "Payment on its way") : (failed?.title ?? "Continue sending")}
      onClose={close}
      key="ask"
    >
      <div className="big num">{cents(pending.cents)}</div>
      <p className="mu" style={{ margin: "4px 0 14px" }} role={failed ? "alert" : undefined}>
        {failed ? failed.text : "to " + who + " on " + pending.network}
        <span className="mono full">{pending.to}</span>
      </p>
      {done ? (
        <>
          <Rows
            rows={[
              [
                "Transaction",
                <a key="t" className="lk" href={"/r/" + done.hash} target="_blank">
                  View receipt
                </a>,
              ],
            ]}
          />
          <button className="btn a l" style={{ marginTop: 16 }} onClick={close}>
            Done
          </button>
        </>
      ) : (
        <>
          <Rows
            rows={[
              ["Network fee", cents(pending.fee)],
              ["Approvals", "1"],
            ]}
          />
          <button className="btn a l" style={{ marginTop: 16 }} onClick={run}>
            {failed ? "Try again" : "Send now"}
          </button>
        </>
      )}
    </Dialog>
  );
}
