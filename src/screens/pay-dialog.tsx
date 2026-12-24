"use client";
import { type ReactNode, useState } from "react";
import type { Transaction } from "@stellar/stellar-sdk";
import { short } from "@/lib/address";
import { type Market, PUBLIC_SITE, type Source } from "@/lib/assets";
import { transferStatus } from "@/lib/circle";
import type { Rate } from "@/lib/money";
import type { Network, Remote } from "@/lib/networks";
import { explain, type Part, type Problem } from "@/lib/pay";
import { FriendlyError, sign, signing } from "@/wallet/session";
import { type Pending, store } from "@/wallet/store";
import { totalOf, useApp, useData } from "./app-state";
import { BOND_TEXT, cents, codeText, nameOfBond, units } from "./format";
import { ChainLinks, Dialog, Flag, Rows, useClose } from "./parts";

export type Order = {
  to: string;
  network: Network;
  name?: string;
  /** How the money gets there: USDC on Stellar, XLM, USDC kept for them to collect, or through Circle. */
  way: "usdc" | "xlm" | "kept" | "bridge";
  opens: boolean;
  xlm?: { rate: Rate; units: bigint };
  memo: string;
  cents: number;
  fee: number;
  parts: Part[];
};
type Step =
  | { at: "agree" }
  | { at: "review" }
  | { at: "running"; labels: string[]; now: number }
  | { at: "done"; hash: string; arrival?: string; late?: boolean; claim?: string }
  | { at: "failed"; problem: Problem; pending?: Pending };

const problemOf = (e: unknown, parts: Part[] = []): Problem =>
  e instanceof FriendlyError
    ? { title: e.title, text: e.message + " Nothing was sold." }
    : explain(e, parts, nameOfBond);

function Steps({ labels, now }: { labels: string[]; now: number }) {
  return (
    <>
      <ol className="steps" role="status">
        {labels.map((s, i) => (
          <li key={s} className={i < now ? "ok" : i === now ? "on" : ""}>
            {s}
          </li>
        ))}
      </ol>
      <p className="fine">Keep this window open.</p>
    </>
  );
}

/** Waits for Circle to deliver, for up to about a minute and a half. Gives the transaction it arrived with. */
async function waitForArrival(hash: string): Promise<string | undefined> {
  const end = Date.now() + 90_000;
  while (Date.now() < end) {
    const s = await transferStatus(hash).catch(() => null);
    if (s?.state === "done") {
      store.setArrival(hash, s.destinationTx!);
      return s.destinationTx;
    }
    if (s?.state === "failed") return undefined;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return undefined;
}

/** Signs and sends one transaction, moving the step list along. */
function useSender() {
  const { session } = useApp();
  return async (tx: Transaction, onSigned: () => void) => {
    const signed = await sign(session!, tx);
    onSigned();
    return (await signing()).submit(signed);
  };
}
function useCopy() {
  const { setToast } = useApp();
  return (text: string, said: string) =>
    navigator.clipboard.writeText(text).then(
      () => setToast(said),
      () => setToast("Your browser blocked copying"),
    );
}
/** Links people send to each other point at the public site when this copy runs on someone's own machine. */
const linkTo = (path: string, m: Market) =>
  (location.hostname === "localhost" && m.mode === "public" ? PUBLIC_SITE : location.origin) + path;

const CloseButton = ({ children, plain }: { children: ReactNode; plain?: boolean }) => (
  <button type="button" className={plain ? "btn l" : "btn a l"} onClick={useClose()}>
    {children}
  </button>
);

/** What leaves your savings, in words and dollars first. Token codes and amounts are the small print. */
function SoldList({ parts, limits }: { parts: Part[]; limits?: boolean }) {
  const { market } = useData();
  return (
    <ul className="list">
      {parts.map((p) => (
        <li key={p.code}>
          <Flag code={p.code} />
          <span className="who">
            <b>{BOND_TEXT[p.code].name}</b>
            <small>
              {units(p.sell)} {codeText(market, p.code)}
              {limits && p.code !== "USDC" && <>, never more than {units(p.max)}</>}
            </small>
          </span>
          <span className="sum">{cents(p.cents)}</span>
        </li>
      ))}
    </ul>
  );
}

export function PayDialog({
  order: first,
  onClose,
  onWithout,
}: {
  order: Order;
  onClose: () => void;
  onWithout: (c: Source) => void;
}) {
  const { session, contacts, refresh, setModal, go, reloadPending } = useApp();
  const { market, holdings } = useData();
  const [order, setOrder] = useState(first);
  const [step, setStep] = useState<Step>({ at: first.way === "xlm" ? "agree" : "review" });
  // What was on screen when the payment was reviewed, before the balances change.
  const [left] = useState(() => totalOf(holdings) - order.cents - order.fee);
  const send = useSender();
  const copy = useCopy();
  const { to, network, parts, way } = order;
  const remote = way === "bridge" ? (network as Remote) : null;
  const who = order.name ?? short(to);
  const own = session!.kind !== "test";
  const pays = cents(order.cents + order.fee);
  const gets = order.xlm ? `${units(order.xlm.units)} XLM` : `${(order.cents / 100).toFixed(2)} USDC`;
  const worth = order.xlm ? `${gets}, worth about ${cents(order.cents)}` : gets;

  const run = async () => {
    const ask = own ? "Approve it in your wallet" : "Approving";
    const sells = remote && parts.some((p) => p.code !== "USDC");
    const labels = remote
      ? [
          ...(sells ? [own ? "Approve the sale in your wallet" : "Approving the sale", "Selling just enough bonds"] : []),
          own ? "Approve the transfer in your wallet" : "Approving the transfer",
          "Sending dollars to " + network,
        ]
      : [ask, way === "kept" ? "Selling and putting it in their name" : "Selling and paying in one go"];
    const show = (now: number) => setStep({ at: "running", labels, now });
    let sold: Pending | undefined;
    try {
      show(0);
      const me = session!.address;
      const { buildHeld, buildSale, buildSend, buildXlmSale } = await signing();
      let hash = "";
      if (way === "kept") {
        const { tx, id } = await buildHeld(market, me, parts, to);
        hash = await send(tx, () => show(1));
        setStep({ at: "done", hash, claim: id });
      } else if (!remote) {
        const tx = order.xlm
          ? await buildXlmSale(market, me, parts, to, order.opens, order.xlm.rate, order.memo)
          : await buildSale(market, me, parts, to, order.memo);
        hash = await send(tx, () => show(1));
        setStep({ at: "done", hash });
      } else {
        if (sells) {
          hash = await send(await buildSale(market, me, parts, me), () => show(1));
          sold = { sale: hash, from: me, to, network: remote, cents: order.cents, fee: order.fee };
          store.addPending(sold);
        }
        const at = sells ? 2 : 0;
        show(at);
        hash = await send(await buildSend(me, to, remote, order.cents, order.fee), () => show(at + 1));
        if (sold) store.removePending(sold.sale);
        sold = undefined;
        const arrival = await waitForArrival(hash);
        setStep({ at: "done", hash, arrival, late: !arrival });
      }
    } catch (e) {
      const problem = sold
        ? {
            title: "The transfer did not start",
            text: "Your bonds are sold and the dollars are safe in your wallet as USDC. You can send them now, or later from Home.",
          }
        : problemOf(e, remote ? parts.filter((p) => p.code !== "USDC") : parts);
      setStep({ at: "failed", problem, pending: sold });
    }
    reloadPending();
    void refresh();
  };

  const leave = () => {
    onClose();
    go("home");
  };

  if (step.at === "agree")
    return (
      <Dialog title="Send XLM instead of USDC?" onClose={onClose} step="agree">
        <p className="lead">
          This wallet can&apos;t receive USDC yet. You still pay {cents(order.cents)} from your bonds, and they get about{" "}
          {cents(order.cents)} in XLM. They don&apos;t need to do anything.
        </p>
        <Rows
          rows={[
            ["You pay", cents(order.cents)],
            ["They get", worth],
            ["You keep", cents(left)],
          ]}
        />
        <p className="fine">
          XLM is Stellar&apos;s own currency. Its price can go up or down.
          {order.opens && " Stellar keeps 1 XLM of it in the new wallet, as it does in every wallet."}
        </p>
        <div className="stack">
          <button className="btn a l" onClick={() => setStep({ at: "review" })}>
            Send XLM
          </button>
          <CloseButton plain>Go back</CloseButton>
        </div>
        <details className="quiet-more">
          <summary>It must be USDC</summary>
          <p>
            Then they have to approve once. On Stellar, a token only arrives after its owner says yes to it. The USDC waits
            on Stellar in their name, you send them a link, and they collect it. Until they do, you can take it back.
          </p>
          <button
            className="btn"
            onClick={() => {
              setOrder({ ...order, way: "kept", xlm: undefined, memo: "" });
              setStep({ at: "review" });
            }}
          >
            Keep USDC for them
          </button>
        </details>
      </Dialog>
    );
  if (step.at === "running")
    return (
      <Dialog title={`Paying ${cents(order.cents)}`} onClose={onClose} lock step="run">
        <Steps labels={step.labels} now={step.now} />
      </Dialog>
    );
  if (step.at === "done")
    return (
      <Dialog title={step.late ? "On its way" : step.claim ? "Waiting for them" : "Payment sent"} onClose={leave} step="done">
        <div className="big">{cents(order.cents)}</div>
        <p className="lead">
          {step.late
            ? `Circle is taking longer than usual. The money has left your wallet and will reach ${who}. Activity shows when it lands.`
            : step.claim
              ? `${gets} is on Stellar in the name of ${who}. Send them the link below so they can collect it.`
              : `${who} received ${worth}${order.xlm ? "," : ""} on ${network}.`}
        </p>
        {step.claim && (
          <button className="btn a l" onClick={() => void copy(linkTo("/claim/" + step.claim, market), "Link copied")}>
            Copy the link for them
          </button>
        )}
        <ChainLinks hash={step.hash} remote={remote} arrival={step.arrival} />
        {!remote && !step.claim && (
          <p className="fine">
            This is test money. Many wallets, MetaMask among them, may only show Stellar&apos;s real network, so it may not
            appear there. The Stellar record above is the proof.
          </p>
        )}
        <h3>Sold from your savings</h3>
        <SoldList parts={parts} />
        <Rows
          rows={[
            ...(order.fee ? ([["Fee", cents(order.fee)]] as [string, string][]) : []),
            ["You paid", pays],
            ["You keep", cents(left)],
          ]}
        />
        <div className="stack">
          <CloseButton plain={!!step.claim}>Done</CloseButton>
          <div className="pair">
            <button className="btn" onClick={() => void copy(linkTo("/r/" + step.hash, market), "Receipt link copied")}>
              Copy receipt link
            </button>
            {!contacts.some((c) => c.address === to) && (
              <button
                className="btn"
                onClick={() => {
                  leave();
                  setModal({ kind: "contact", address: to, network: remote ?? "" });
                }}
              >
                Save contact
              </button>
            )}
          </div>
        </div>
      </Dialog>
    );
  if (step.at === "failed") {
    const { problem, pending } = step;
    return (
      <Dialog title={problem.title} onClose={pending ? leave : onClose} step="failed">
        <p className="lead" role="alert">
          {problem.text}
        </p>
        <div className="stack">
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
            <CloseButton>Review again</CloseButton>
          )}
          {!pending && problem.code && parts.length > 1 && (
            <button className="btn l" onClick={() => onWithout(problem.code!)}>
              Pay without {nameOfBond(problem.code)}
            </button>
          )}
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog title="Check and pay" onClose={onClose} step="review">
      <div className="big">{cents(order.cents)}</div>
      <p className="lead">
        to {who} on {network}
        <span className="addr">{to}</span>
      </p>
      <Rows
        rows={[
          ["You pay", pays],
          [way === "kept" ? "They collect" : "They get", worth],
          ["Network fee", remote ? cents(order.fee) : "Under $0.01"],
          ...(order.memo ? ([["Memo", order.memo]] as [string, string][]) : []),
          ["You keep", cents(left)],
        ]}
      />
      <h3>Sold from your savings</h3>
      <SoldList parts={parts} limits />
      <p className="fine">
        {own && remote ? "Your wallet asks you twice: once to sell, once to send. " : ""}
        If a price moves past its limit, everything is cancelled and you keep your bonds.
      </p>
      <button className="btn a l" onClick={run}>
        Pay {cents(order.cents)}
      </button>
    </Dialog>
  );
}

/** Finishes a payment to another network that stopped after the bonds were sold. */
export function ContinueDialog({ pending }: { pending: Pending }) {
  const { contacts, session, setModal, refresh, reloadPending } = useApp();
  const [step, setStep] = useState<Step>({ at: "review" });
  const send = useSender();
  const close = () => setModal(null);
  const who = contacts.find((c) => c.address === pending.to)?.name ?? short(pending.to);
  const run = async () => {
    const labels = [
      session!.kind === "test" ? "Approving the transfer" : "Approve the transfer in your wallet",
      "Sending dollars to " + pending.network,
    ];
    try {
      setStep({ at: "running", labels, now: 0 });
      const { buildSend } = await signing();
      const tx = await buildSend(pending.from, pending.to, pending.network, pending.cents, pending.fee);
      const hash = await send(tx, () => setStep({ at: "running", labels, now: 1 }));
      store.removePending(pending.sale);
      reloadPending();
      const arrival = await waitForArrival(hash);
      setStep({ at: "done", hash, arrival, late: !arrival });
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
      <Dialog title={`Sending ${cents(pending.cents)}`} onClose={close} lock step="run">
        <Steps labels={step.labels} now={step.now} />
      </Dialog>
    );
  const done = step.at === "done" ? step : null;
  const failed = step.at === "failed" ? step.problem : null;
  return (
    <Dialog
      title={done ? (done.late ? "On its way" : "Payment sent") : (failed?.title ?? "Continue sending")}
      onClose={close}
      step={done ? "done" : "ask"}
    >
      <div className="big">{cents(pending.cents)}</div>
      <p className="lead" role={failed ? "alert" : undefined}>
        {failed ? failed.text : `to ${who} on ${pending.network}`}
        <span className="addr">{pending.to}</span>
      </p>
      {done ? (
        <>
          <ChainLinks hash={done.hash} remote={pending.network} arrival={done.arrival} />
          <CloseButton>Done</CloseButton>
        </>
      ) : (
        <>
          <Rows rows={[["Network fee", cents(pending.fee)]]} />
          <button className="btn a l" onClick={run}>
            {failed ? "Try again" : "Send now"}
          </button>
        </>
      )}
    </Dialog>
  );
}
