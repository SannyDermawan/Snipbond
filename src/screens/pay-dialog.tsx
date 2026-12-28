"use client";
import { type ReactNode, useEffect, useState } from "react";
import type { Transaction } from "@stellar/stellar-sdk";
import { short } from "@/lib/address";
import { type Market, PUBLIC_SITE, type Source } from "@/lib/assets";
import { findContact, inOrder, putContact } from "@/lib/contacts";
import { transferStatus } from "@/lib/circle";
import type { Rate } from "@/lib/money";
import type { Network, Remote } from "@/lib/networks";
import type { PoolSale } from "@/lib/tx";
import { explain, type Part, type Problem } from "@/lib/pay";
import { accountInside } from "@/lib/strkey";
import { FriendlyError, sign, signing } from "@/wallet/session";
import { transfer, whileSending } from "@/wallet/transfer";
import { type Pending, store } from "@/wallet/store";
import { totalOf, useApp, useData } from "./app-state";
import { BOND_TEXT, cents, codeText, nameOfBond, units } from "./format";
import { MainnetCheck } from "./realmarket";
import { ChainLinks, Cut, Dialog, Flag, Icon, Rows, useClose } from "./parts";

export type Order = {
  to: string;
  network: Network;
  name?: string;
  /** How the money gets there: USDC on Stellar, XLM, USDC kept for them to collect, or through Circle. */
  way: "usdc" | "xlm" | "kept" | "bridge";
  /** Why USDC cannot reach them: the account is not open yet, USDC is not turned on, or its limit is reached. */
  why: "new" | "off" | "full";
  opens: boolean;
  xlm?: { rate: Rate; units: bigint };
  memo: string;
  cents: number;
  fee: number;
  parts: Part[];
  /** Set when one contract call can sell these bonds and send the dollars to another network, in one approval. */
  sales?: PoolSale[];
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

/** What to say when a payment to another network stopped, and what is certain about it. */
const stoppedAs = (p: Pending): Problem =>
  p.sent
    ? {
        title: "We lost the connection",
        text: "The dollars may already be on their way. Continue, and we first check that, so they are never sent twice.",
      }
    : {
        title: "The transfer did not start",
        text: "Your bonds are sold and the dollars are safe in your wallet as USDC. You can send them now, or later from Home.",
      };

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
      () => (setToast(said), true),
      () => (setToast("Your browser blocked copying"), false),
    );
}
/** The whole row can be pressed. What looks like a button on the right says what happens, and then that it did. */
function CopyReceipt({ link }: { link: string }) {
  const copy = useCopy();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <button onClick={() => void copy(link, "Receipt link copied").then(setCopied)}>
      Copy a receipt link
      <span className={copied ? "act did" : "act"} aria-hidden="true">
        <Icon k={copied ? "ok" : "copy"} />
        {copied ? "Copied" : "Copy"}
      </span>
    </button>
  );
}
/** Links people send to each other point at the public site when this copy runs on someone's own machine. */
const linkTo = (path: string, m: Market) =>
  (location.hostname === "localhost" && m.mode === "public" ? PUBLIC_SITE : location.origin) + path;

export const CloseButton = ({ children, plain }: { children: ReactNode; plain?: boolean }) => (
  <button type="button" className={plain ? "btn" : "btn a"} onClick={useClose()}>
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

const WHY = {
  new: {
    title: "This wallet is new on Stellar",
    small: "A first XLM deposit makes it active.",
    text: (c: string) =>
      `Until then it can't receive USDC, so we can send XLM. You still pay ${c} from your bonds, they get about ${c} in XLM, and their wallet becomes active.`,
    after:
      "Stellar keeps 1 XLM in every wallet. To receive USDC later, they still have to turn it on themselves. The price of XLM can go up or down.",
  },
  off: {
    title: "This wallet hasn't turned on USDC",
    small: "It is active, but can't receive USDC yet.",
    text: (c: string) =>
      `Its owner has to turn USDC on first. We can send XLM instead, which every active wallet can receive. You still pay ${c} from your bonds, and they get about ${c} in XLM.`,
    after: "XLM is Stellar's own currency. Its price can go up or down.",
  },
  full: {
    title: "This wallet can't take this much USDC",
    small: "Its owner set a limit on it.",
    text: (c: string) =>
      `We can send XLM instead, which every active wallet can receive. You still pay ${c} from your bonds, and they get about ${c} in XLM.`,
    after: "XLM is Stellar's own currency. Its price can go up or down.",
  },
};

export function PayDialog({
  order: first,
  onClose,
  onWithout,
}: {
  order: Order;
  onClose: () => void;
  onWithout: (c: Source) => void;
}) {
  const { session, contacts, setContacts, refresh, setModal, go, reloadPending } = useApp();
  const { market, holdings } = useData();
  const [order, setOrder] = useState(first);
  const [step, setStep] = useState<Step>({ at: first.way === "xlm" ? "agree" : "review" });
  // What was on screen when the payment was reviewed, before the balances change.
  const [left] = useState(() => totalOf(holdings) - order.cents - order.fee);
  const send = useSender();
  const copy = useCopy();
  const { to, network, parts, way } = order;
  const remote = way === "bridge" ? (network as Remote) : null;
  const known = findContact(contacts, to, network);
  /** They were saved, but not for the network of this payment. Stays once pressed, to show that it worked. */
  const [adds] = useState(() => !!known?.networks && !!remote && !known.networks.includes(remote));
  const added = !!remote && !!known?.networks?.includes(remote);
  const who = order.name ?? short(to);
  const own = session!.kind !== "test";
  const pays = cents(order.cents + order.fee);
  const gets = order.xlm ? `${units(order.xlm.units)} XLM` : `${(order.cents / 100).toFixed(2)} USDC`;
  const worth = order.xlm ? `${gets}, worth about ${cents(order.cents)}` : gets;

  const run = async () => {
    const ask = own ? "Approve it in your wallet" : "Approving";
    const { sales } = order;
    const sells = remote && !sales && parts.some((p) => p.code !== "USDC");
    const labels = sales
      ? [ask, "Selling just enough bonds and sending dollars to " + network]
      : remote
        ? [
            ...(sells
              ? [own ? "Approve the sale in your wallet" : "Approving the sale", "Selling just enough bonds"]
              : []),
            own ? "Approve the transfer in your wallet" : "Approving the transfer",
            "Sending dollars to " + network,
          ]
        : [ask, way === "kept" ? "Selling and putting it in their name" : "Selling and paying in one go"];
    const show = (now: number) => setStep({ at: "running", labels, now });
    /** The name of a payment to another network, once it can stop half way. */
    let id = "";
    try {
      show(0);
      const me = session!.address;
      const { buildHeld, buildSale, buildXlmSale } = await signing();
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
        }
        const at = sells ? 2 : 0;
        const p: Pending = {
          sale: hash || crypto.randomUUID(),
          from: me,
          to,
          network: remote,
          cents: order.cents,
          fee: order.fee,
          sales,
        };
        id = p.sale;
        hash = await whileSending(p, () => {
          store.addPending(p);
          return transfer(session!, p, { ask: () => show(at), signed: () => show(at + 1) });
        });
        const arrival = await waitForArrival(hash);
        setStep({ at: "done", hash, arrival, late: !arrival });
      }
    } catch (e) {
      let stuck = store.pending(session!.address).find((p) => p.sale === id);
      // Nothing was sold and nothing left, so there is nothing to continue.
      if (stuck && !stuck.sent && !sells) {
        store.removePending(id);
        stuck = undefined;
      }
      const problem = stuck ? stoppedAs(stuck) : problemOf(e, remote ? parts.filter((p) => p.code !== "USDC") : parts);
      setStep({ at: "failed", problem, pending: stuck });
    }
    reloadPending();
    void refresh();
  };

  const leave = () => {
    onClose();
    go("home");
  };

  if (step.at === "agree") {
    const say = WHY[order.why];
    const paid = cents(order.cents);
    return (
      <Dialog title="Send XLM instead of USDC?" onClose={onClose} step="agree">
        <div className="why">
          <span className="face">
            <Icon k="wallet" />
          </span>
          <span className="who">
            <b>{say.title}</b>
            <small>{say.small}</small>
          </span>
        </div>
        <p className="lead">{say.text(paid)}</p>
        <Rows
          rows={[
            ["You pay", paid],
            ["They get", `${gets}, about ${paid}`],
            ["You keep", cents(left)],
          ]}
        />
        <p className="fine">{say.after}</p>
        <div className="stack">
          <button className="btn a" onClick={() => setStep({ at: "review" })}>
            Send XLM
          </button>
          <CloseButton plain>Go back</CloseButton>
        </div>
        {order.why !== "full" && !accountInside(to) && (
          <details className="quiet-more">
            <summary>It must be USDC</summary>
            <p>
              Then they have to approve once. On Stellar, a token only arrives after its owner says yes to it. The USDC
              waits on Stellar in their name, you send them a link, and they collect it. Until they do, you can take it
              back.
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
        )}
      </Dialog>
    );
  }
  if (step.at === "running")
    return (
      <Dialog title={`Paying ${cents(order.cents)}`} onClose={onClose} lock step="run">
        <Steps labels={step.labels} now={step.now} />
      </Dialog>
    );
  if (step.at === "done")
    return (
      <Dialog
        title={step.late ? "On its way" : step.claim ? "Waiting for them" : "Payment sent"}
        onClose={leave}
        step="done"
        whole={step.late || step.claim ? "wait" : "ok"}
      >
        <div className="big">{cents(order.cents)}</div>
        <p className="lead">
          {step.late
            ? `Circle is taking longer than usual. The money has left your wallet and will reach ${who}. Activity shows when it lands.`
            : step.claim
              ? `${gets} is on Stellar in the name of ${who}. Send them the link below so they can collect it.`
              : `${who} received ${worth}${order.xlm ? "," : ""} on ${network}`}
        </p>
        {step.claim && (
          <button className="btn a" onClick={() => void copy(linkTo("/claim/" + step.claim, market), "Link copied")}>
            Copy the link for them
          </button>
        )}
        <ChainLinks hash={step.hash} remote={remote} arrival={step.arrival} />
        <ul className="card list acts">
          <li>
            <details>
              <summary>
                See what was sold
                <Icon k="down" />
              </summary>
              <SoldList parts={parts} />
              <Rows
                rows={[
                  ...(order.fee ? ([["Fee", cents(order.fee)]] as [string, string][]) : []),
                  ["You paid", pays],
                  ["You keep", cents(left)],
                ]}
              />
            </details>
          </li>
          <li>
            <CopyReceipt link={linkTo("/r/" + step.hash, market)} />
          </li>
          {known && adds && (
            <li>
              <button
                onClick={() =>
                  !added &&
                  setContacts(
                    putContact(contacts, { ...known, networks: inOrder([...known.networks!, network]) }, known),
                  )
                }
              >
                Save {network} for {known.name}
                <span className={added ? "act did" : "act"} aria-hidden="true">
                  <Icon k={added ? "ok" : "add"} />
                  {added ? "Saved" : "Save"}
                </span>
              </button>
            </li>
          )}
          {!known && (
            <li>
              <button
                onClick={() => {
                  leave();
                  setModal({ kind: "contact", address: to, network: remote ?? "", name: order.name });
                }}
              >
                Save this person
                <span className="act" aria-hidden="true">
                  <Icon k="add" />
                  Save
                </span>
              </button>
            </li>
          )}
        </ul>
        {!remote && !step.claim && (
          <p className="fine">
            This is test money. Many wallets, MetaMask among them, may only show Stellar&apos;s real network, so it may
            not appear there. The record above is the proof.
          </p>
        )}
        <div className="go">
          <CloseButton plain={!!step.claim}>Done</CloseButton>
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
              className="btn a"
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
            <button className="btn" onClick={() => onWithout(problem.code!)}>
              Pay without {nameOfBond(problem.code)}
            </button>
          )}
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog title={order.name ? `Pay ${order.name}?` : "Pay this wallet?"} onClose={onClose} step="review">
      <div className="big">{cents(order.cents)}</div>
      <Cut
        part={order.cents + order.fee}
        of={left + order.cents + order.fee}
        them={order.name ? `${order.name} gets` : "They get"}
        gets={order.xlm ? "About " + cents(order.cents) : cents(order.cents)}
        keeps={cents(left)}
      />
      <Rows
        rows={[
          [
            "Goes to",
            <span key="to">
              {network}
              <span className="addr">{to}</span>
            </span>,
          ],
          [way === "kept" ? "They collect" : "Arrives as", worth],
          ["Fee", remote ? cents(order.fee) : "Under $0.01"],
          ...(order.memo ? ([["Memo", order.memo]] as [string, string][]) : []),
          ...(way === "kept"
            ? []
            : ([["Takes", remote ? "Usually under 30 seconds" : "Under 10 seconds"]] as [string, string][])),
        ]}
      />
      <details className="quiet-more sold">
        <summary>See what is sold</summary>
        <SoldList parts={parts} limits />
        <p className="fine">
          If a price moves past its limit while you pay, everything is cancelled and you keep your bonds.
        </p>
      </details>
      {own && remote && parts.some((p) => p.code !== "USDC") && (
        <p className="fine">
          {order.sales
            ? "Your wallet asks you once. The bonds are sold and the dollars are sent together, or nothing happens."
            : "Your wallet asks you twice: once to sell, once to send."}
        </p>
      )}
      <MainnetCheck parts={parts} />
      <button className="btn a" onClick={run}>
        Pay {cents(order.cents)}
      </button>
    </Dialog>
  );
}

/** Finishes a payment to another network that stopped after the bonds were sold. */
export function ContinueDialog({ pending }: { pending: Pending }) {
  const { contacts, session, setModal, setToast, refresh, reloadPending } = useApp();
  const [step, setStep] = useState<Step>({ at: "review" });
  const close = () => setModal(null);
  const who = findContact(contacts, pending.to, pending.network)?.name ?? short(pending.to);
  const run = async () => {
    const show = (first: string, now: number) =>
      setStep({ at: "running", labels: [first, "Sending dollars to " + pending.network], now });
    const ask = session!.kind === "test" ? "Approving the transfer" : "Approve the transfer in your wallet";
    try {
      const hash = await whileSending(pending, async () => {
        reloadPending();
        // What another tab, or an earlier try, did with it since this window opened.
        const p = store.pending(session!.address).find((x) => x.sale === pending.sale);
        if (!p) return pending.sent?.hash ?? "";
        if (p.sent) show("Checking if it already arrived", 0);
        else show(ask, 0);
        return transfer(session!, p, { ask: () => show(ask, 0), signed: () => show(ask, 1) });
      });
      reloadPending();
      if (!hash) {
        close();
        return setToast("This payment was already sent");
      }
      setStep({
        at: "running",
        labels: ["The transfer is on Stellar", "Sending dollars to " + pending.network],
        now: 1,
      });
      const arrival = await waitForArrival(hash);
      setStep({ at: "done", hash, arrival, late: !arrival });
    } catch (e) {
      const p = store.pending(session!.address).find((x) => x.sale === pending.sale);
      setStep({
        at: "failed",
        pending: p,
        problem: p?.sent
          ? stoppedAs(p)
          : pending.sales
            ? problemOf(e)
            : {
                title: problemOf(e).title,
                text: "The dollars are still in your wallet as USDC. Try again when you are ready.",
              },
      });
      reloadPending();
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
      ) : step.at === "failed" && !step.pending ? (
        <CloseButton>Close</CloseButton>
      ) : (
        <>
          <Rows rows={[["Network fee", cents(pending.fee)]]} />
          <button className="btn a" onClick={run}>
            {failed ? "Try again" : pending.sent ? "Check and continue" : "Send now"}
          </button>
        </>
      )}
    </Dialog>
  );
}
