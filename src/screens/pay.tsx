"use client";
import { type CSSProperties, type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { kind, networkOf } from "@/lib/address";
import { POOLED, type Source, TEST_WALLET } from "@/lib/assets";
import { accountInside } from "@/lib/strkey";
import { findContact, inOrder, putContact, startOn } from "@/lib/contacts";
import { bridgeFee } from "@/lib/circle";
import { parseCents } from "@/lib/money";
import { EVM, isRemote, type Network } from "@/lib/networks";
import {
  lookUp,
  openingCents,
  type Part,
  partsOf,
  planBest,
  planSale,
  type Recipient,
  settle,
  usable,
  xlmFor,
} from "@/lib/pay";
import { readAddress, readMemo } from "@/lib/qr";
import { RATES, RATES_FROM } from "@/lib/rates";
import { signing } from "@/wallet/session";
import { totalOf, useApp, useData } from "./app-state";
import { BOND_TEXT, cents, initials, units } from "./format";
import { nameOf, recipientOf } from "./activity";
import { Keypad } from "./keypad";
import { Cut, Dialog, Flag, Help, Icon, useTouch, useWide } from "./parts";
import { CloseButton, type Order, PayDialog } from "./pay-dialog";
import { ScanButtons } from "./scan";

/** Circle's live fee for a network, in cents. Undefined while loading, null if Circle does not answer. */
function useFee(net: Network | "") {
  const [fee, setFee] = useState<{ net: string; cents: number | null }>();
  const [again, retry] = useState(0);
  useEffect(() => {
    if (!net || !isRemote(net)) return;
    let live = true;
    const load = () =>
      bridgeFee(net)
        .then((c) => live && setFee({ net, cents: c }))
        .catch(() => live && setFee({ net, cents: null }));
    void load();
    const timer = setInterval(load, 20_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [net, again]);
  const value = !net || net === "Stellar" ? 0 : fee?.net === net ? fee.cents : undefined;
  return [value, () => retry((n) => n + 1)] as const;
}

/** What a Stellar address can receive, looked up half a second after typing stops. */
function useRecipient(to: string, net: Network | "", amount: number) {
  const [found, setFound] = useState<{ key: string; is: Recipient | "failed" }>();
  const [again, retry] = useState(0);
  const key = `${to} ${amount} ${again}`;
  useEffect(() => {
    if (net !== "Stellar") return;
    let live = true;
    const t = setTimeout(async () => {
      const is = await lookUp(to, amount).catch(() => "failed" as const);
      if (live) setFound({ key, is });
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [to, net, amount, key]);
  // Keep the last answer for the same address while the amount changes, so the page does not flicker.
  const same = found?.key.startsWith(to + " ") ? found : undefined;
  return { is: same?.is, fresh: found?.key === key, retry: () => retry((n) => n + 1) };
}

const QUICK = [100, 500, 1000, 2500];
const dollars = (c: number) => (c / 100).toFixed(2);
const longShort = (a: string) => (a.length > 20 ? a.slice(0, 8) + "…" + a.slice(-8) : a);

/** The people paid last, each once, to pay again with one press. */
function Again({ onPick }: { onPick: (address: string, network: string) => void }) {
  const { contacts } = useApp();
  const { history } = useData();
  const last = history
    .filter((e) => e.kind === "pay")
    .filter((e, i, all) => all.findIndex((x) => recipientOf(x) === recipientOf(e)) === i)
    .slice(0, 3);
  if (!last.length) return null;
  return (
    <section className="card again">
      <h2>Pay again</h2>
      <ul className="list">
        {last.map((e) => {
          const name = nameOf(e, contacts);
          return (
            <li key={e.hash}>
              <button type="button" onClick={() => onPick(recipientOf(e), e.network === "Stellar" ? "" : e.network)}>
                <span className="face">{name.includes("…") ? <Icon k="wallet" /> : initials(name)}</span>
                <span className="who">
                  <b>{name}</b>
                  <small>
                    Last time {e.usd ? cents(Math.round(Number(e.usd) * 100)) : "in XLM"} on {e.network}
                  </small>
                </span>
                <Icon k="r" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The whole payment on one page. `band` is the short form that sits on Home on large screens. */
export function Pay({ band }: { band?: boolean }) {
  const wide = useWide();
  const { contacts, setContacts, settings, session, prefill, setPrefill, setModal, setToast, go } = useApp();
  const { holdings, quotes, history, market } = useData();
  const [to, setTo] = useState(prefill?.to ?? "");
  /** A whole address is shown as a wallet, not as a line of text. */
  const [asWallet, setAsWallet] = useState(!!prefill?.to);
  const [picked, setPicked] = useState(prefill?.network ?? "");
  const [text, setText] = useState("");
  const [memo, setMemo] = useState("");
  const [showMemo, setShowMemo] = useState(false);
  /** The bonds that pay. Null until someone picks: then it is every bond. */
  const [on, setOn] = useState<Source[] | null>(() =>
    prefill?.from.length
      ? prefill.from
      : settings.from !== "ALL" && holdings.some((h) => h.code === settings.from && h.cents)
        ? [settings.from]
        : null,
  );
  /** The same from each bond. Otherwise the bonds that earn least pay first. */
  const [even, setEven] = useState(false);
  /** Dollars someone set for each bond. Null while the app works them out. */
  const [mine, setMine] = useState<Partial<Record<Source, string>> | null>(null);
  /** The sheet with the bonds. Someone who only wants to pay never has to see it. */
  const [details, setDetails] = useState(false);
  /** The field the big keys type into. */
  const [typing, setTyping] = useState<"am" | Source | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  /** Looking for the shortest way to sell and send, just before the last check opens. */
  const [routing, setRouting] = useState(false);
  const touch = useTouch();
  const wallet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setPrefill(null);
    // The signing code is large. Fetch it while the person is typing.
    const t = setTimeout(() => void signing(), 1200);
    return () => clearTimeout(t);
  }, [setPrefill]);

  const type = kind(to);
  const inside = accountInside(to);
  const net = networkOf(to, picked);
  const remote = isRemote(net) ? net : null;
  const contact = findContact(contacts, to, picked);
  const amount = parseCents(text);
  const [fee, retryFee] = useFee(net);
  const found = useRecipient(to, net, amount);
  const them = found.is === "failed" ? undefined : found.is;
  const xlm = quotes.xlm;
  const viaXlm = !remote && them?.gets === "XLM";

  const total = totalOf(holdings);
  // Dollars already in the wallet cannot be turned into XLM, so bonds pay for that.
  const spendable = holdings.filter((h) => h.cents && h.rate && !(viaXlm && h.code === "USDC"));
  const from = on ? spendable.filter((h) => on.includes(h.code)) : usable(spendable, []);
  const available = totalOf(from);
  const cost = amount + (fee ?? 0);
  const plan = (cents: number) =>
    (even ? planSale : planBest)(
      from,
      cents,
      from.map((h) => h.code),
      settings.slip,
    );
  const shared = !mine && from.length ? plan(cost) : null;
  const own: Partial<Record<Source, string>> =
    mine ?? Object.fromEntries((amount && shared ? shared : []).map((p) => [p.code, dollars(p.cents)]));
  const owns = from.map((h) => ({ code: h.code, cents: parseCents(own[h.code] ?? ""), cap: h.cents }));
  const covered = owns.reduce((t, o) => t + o.cents, 0);
  const over = mine ? owns.find((o) => o.cents > o.cap) : undefined;
  const parts: Part[] | null = !mine ? shared : covered === cost && !over ? partsOf(from, owns, settings.slip) : null;
  const xlmUnits = xlm && parts ? parts.reduce((t, p) => t + xlmFor(p.cents, xlm.rate), 0n) : 0n;

  const put = (c: number) => setText(dollars(c));
  const putOwn = (m: Map<Source, number> | null) =>
    m && setMine(Object.fromEntries([...m].map(([code, c]) => [code, c ? dollars(c) : ""])));
  // When the amount or the fee changes, amounts that covered it before keep covering it.
  const before = useRef(cost);
  useEffect(() => {
    if (mine && cost && covered === before.current)
      putOwn(covered ? settle(cost, owns) : new Map(plan(cost)?.map((p) => [p.code, p.cents])));
    before.current = cost;
  }, [cost]);
  const all = () => {
    setOn(null);
    setMine(null);
  };
  const split = () => {
    setMine(null);
    setEven(!even);
    // It splits between the ticked ones. With fewer than two there is nothing to split, so every bond joins.
    if (!even && from.length < 2) setOn(null);
  };
  const toggle = (c: Source) => {
    const now = from.map((h) => h.code);
    const adds = !now.includes(c);
    setOn(adds ? [...now, c] : now.filter((x) => x !== c));
    if (!mine) return;
    // Without a bond, the others pay its part.
    const rest = adds
      ? null
      : settle(
          cost,
          owns.filter((o) => o.code !== c),
        );
    if (rest) putOwn(rest);
    else setMine({ ...mine, [c]: "" });
  };

  const paste = (address: string, whole = true) => {
    setTo(address);
    setAsWallet(whole && !!kind(address));
    setPicked(startOn(findContact(contacts, address), history, recipientOf));
    setMemo("");
    setShowMemo(false);
  };
  const typeAddress = (value: string) => {
    const v = value.trim();
    const jumped = Math.abs(v.length - to.length) > 4;
    paste(v, jumped);
    if (jumped && kind(v)) requestAnimationFrame(() => wallet.current?.focus());
  };

  /** A QR code only fills in the form. Paying still goes through the same checks. */
  const scanned = (text: string) => {
    const r = readAddress(text);
    if (!r) return "This QR code holds no wallet address we can pay.";
    paste(r.to);
    if (r.network) setPicked(r.network);
    if (r.cents) put(r.cents);
    if (r.memo) {
      setMemo(r.memo);
      setShowMemo(true);
    }
    requestAnimationFrame(() => wallet.current?.focus());
    return null;
  };
  const scannedMemo = (text: string) => {
    const m = readMemo(text);
    if (!m) return "This QR code holds no memo. Exchanges show the memo as a second code.";
    setMemo(m);
    return null;
  };

  /** What is wrong with the amount, and what is wrong with the bonds that pay for it. */
  let wrongAmount: ReactNode = null;
  let wrongBonds: ReactNode = null;
  const most = totalOf(spendable) - (fee ?? 0);
  const least = xlm ? openingCents(xlm.rate) : 0;
  if (text && !amount && typing !== "am")
    wrongAmount = <Help text="Type an amount in dollars and cents, like 5 or 12.50." />;
  else if (!total)
    wrongAmount = (
      <Help
        text="You have no savings to pay with yet."
        action="Get free test bonds"
        act={() => setModal({ kind: "add", code: "ALL" })}
      />
    );
  else if (amount && remote && amount < 100)
    wrongAmount = <Help text={`Payments to ${remote} start at $1.00.`} action="Make it $1.00" act={() => put(100)} />;
  else if (amount && viaXlm && !xlm)
    wrongAmount = (
      <Help
        text="Our test market cannot pay in XLM right now."
        action="Use our test wallet"
        act={() => paste(TEST_WALLET)}
      />
    );
  else if (amount && viaXlm && them.opens && amount < least)
    wrongAmount = (
      <Help
        text={`This wallet is new. Its first deposit has to be at least 1 XLM, about ${cents(least)}, or Stellar does not make it active.`}
        action={`Make it ${cents(least)}`}
        act={() => put(least)}
      />
    );
  else if (amount && amount > most)
    wrongAmount = (
      <Help
        text={`You have ${cents(totalOf(spendable))} to pay with${fee ? ", and the fee comes out of that too" : ""}.`}
        action={most > (remote ? 99 : 0) ? `Pay ${cents(most)}` : "Get more test bonds"}
        act={() => {
          if (most <= (remote ? 99 : 0)) return setModal({ kind: "add", code: "ALL" });
          all();
          put(most);
        }}
      />
    );
  else if (amount && settings.keep > 0 && total - cost < settings.keep * 100)
    wrongAmount = (
      <Help
        text={`You asked us to always keep ${cents(settings.keep * 100)}. This payment would go below that.`}
        action="Change that"
        act={() => go("settings")}
      />
    );
  else if (amount && fee === null)
    wrongAmount = (
      <Help
        text={`Circle, which carries dollars to ${remote}, did not tell us its fee.`}
        action="Ask again"
        act={retryFee}
      />
    );
  else if (!from.length)
    wrongBonds = <Help text="Pick at least one to pay from." action="Use all my bonds" act={all} />;
  else if (amount && cost > available)
    wrongBonds = (
      <Help text={`These hold ${cents(available)}, which is not enough.`} action="Use all my bonds" act={all} />
    );
  else if (over)
    wrongBonds = (
      <Help
        text={`You have ${cents(over.cap)} of ${BOND_TEXT[over.code].name}.`}
        action={`Use ${cents(over.cap)}`}
        act={() => setMine({ ...own, [over.code]: dollars(over.cap) })}
      />
    );
  else if (amount && mine && covered !== cost)
    wrongBonds = (
      <Help
        text={
          covered < cost ? `${cents(cost - covered)} still to cover.` : `That is ${cents(covered - cost)} too much.`
        }
        action={covered < cost ? "Add the rest" : "Take it off"}
        act={() => putOwn(settle(cost, owns))}
      />
    );

  let who: ReactNode = null;
  let wrong = false;
  if (to && !type) {
    wrong = true;
    who = (
      <Help
        text="That is not a complete wallet address. Copy all of it and paste it again."
        action="Clear it"
        act={() => paste("")}
      />
    );
  } else if ((inside ?? to) === session!.address) {
    wrong = true;
    who = <Help text="This is your own address." action="Use our test wallet" act={() => paste(TEST_WALLET)} />;
  } else if (to && !net) who = "This address works on several networks. Which one do they use?";
  else if (found.is === "failed") {
    wrong = true;
    who = <Help text="We could not look up this address." action="Try again" act={found.retry} />;
  } else if (inside && them?.opens) {
    // Opening an account cannot carry the number, so the owner could not tell whose money it is.
    wrong = true;
    who = (
      <Help
        text="The account behind this address is not active yet, so your payment could get lost there. Ask them for another address."
        action="Clear it"
        act={() => paste("")}
      />
    );
  } else if (viaXlm)
    who = `${them.opens ? "This wallet is new on Stellar and can't" : them.full ? "This wallet can't take this much USDC" : "This wallet can't"}${them.full ? "" : " receive USDC yet"}, so they would get XLM worth the same. We ask you first.`;
  else if (contact && remote && contact.networks && !contact.networks.includes(remote))
    who = (
      <Help
        text={`You have not saved ${remote} for ${contact.name}. Check with them that they use it.`}
        action={"Save " + remote}
        act={() => {
          setContacts(putContact(contacts, { ...contact, networks: inOrder([...contact.networks!, remote]) }, contact));
          setToast(`${remote} saved for ${contact.name}`);
        }}
      />
    );
  else if (inside) who = "This address already says whose money it is, so it needs no memo.";
  else if (contact && net) who = "On " + net;

  const memoTooLong = new TextEncoder().encode(memo).length > 28;
  const memoMissing = !remote && !!them?.needsMemo && !memo;
  const asksMemo = net === "Stellar" && !inside && (showMemo || !!them?.needsMemo);
  const checking = !!net && !wrong && (remote ? fee === undefined : !them || !found.fresh);
  const stuck = !!wrongAmount || !!wrongBonds || wrong || memoTooLong;
  /** The first thing still to fill in. */
  const missing = !to || !type ? "to" : !net ? "net" : !amount ? "am" : memoMissing ? "me" : null;

  const pays = new Map(amount || mine ? parts?.map((p) => [p.code, p.cents]) : []);
  const name =
    contact?.name ??
    (to === TEST_WALLET
      ? "Snipbond's test wallet"
      : them?.opens
        ? "A new wallet"
        : net
          ? "A wallet on " + net
          : "Their wallet");
  const review = async (e?: FormEvent) => {
    e?.preventDefault();
    if (missing) {
      const at = document.getElementById(missing);
      at?.scrollIntoView({ block: "center" });
      return at?.focus();
    }
    if (stuck || checking || routing || !parts || typeof fee !== "number") return;
    (document.activeElement as HTMLElement | null)?.blur();
    let once: Pick<Order, "parts" | "sales"> | null = null;
    if (remote && parts.some((p) => POOLED.includes(p.code))) {
      setRouting(true);
      // Without an answer soon, the payment simply takes the usual way.
      const late = new Promise<null>((r) => setTimeout(() => r(null), 5000));
      const ask = signing().then((s) => s.inOneGo(market, session!.address, parts, settings.slip));
      once = await Promise.race([ask.catch(() => null), late]);
      setRouting(false);
    }
    setOrder({
      to,
      network: net as Network,
      name: contact?.name ?? (to === TEST_WALLET ? name : undefined),
      way: remote ? "bridge" : viaXlm ? "xlm" : "usdc",
      why: them?.opens ? "new" : them?.full ? "full" : "off",
      opens: !!them?.opens,
      xlm: viaXlm ? { rate: xlm!.rate, units: xlmUnits } : undefined,
      memo: asksMemo ? memo : "",
      cents: amount,
      fee,
      parts,
      ...once,
    });
  };
  const shows = amount > 0 && total >= cost;
  /** Behaves like any text field. Touch screens get the big keys in place of their own keyboard. */
  const field = (id: "am" | Source) => ({
    inputMode: touch ? ("none" as const) : ("decimal" as const),
    autoComplete: "off",
    size: 1,
    onFocus: (e: { currentTarget: HTMLInputElement }) => {
      setTyping(id);
      if (!touch) return e.currentTarget.select();
      // Once the keys are up, bring the field above them.
      const box = e.currentTarget.closest(".card, .band, li");
      setTimeout(
        () => box?.scrollIntoView({ block: id === "am" && (band || !wide) ? "start" : "nearest", behavior: "smooth" }),
        60,
      );
    },
    onBlur: () => {
      // A moment later, so that the page does not move away from the finger that is pressing something else.
      setTimeout(() => setTyping((now) => (now === id ? null : now)), 180);
      if (id === "am") amount && put(amount);
      else if (mine && parseCents(own[id] ?? "")) setMine({ ...own, [id]: dollars(parseCents(own[id]!)) });
    },
  });
  const clean = (v: string) => v.replace(",", ".").replace(/[$\s]/g, "");
  const problem = (
    <div className="say bad" role="status">
      {wrongBonds}
    </div>
  );
  const sheet = details && (
    <Dialog
      title={amount ? `Where the ${cents(cost)} comes from` : "Where the money comes from"}
      onClose={() => setDetails(false)}
    >
      <p className="lead">
        {mine
          ? "Type how much each one pays."
          : even
            ? "We take the same from each one you picked."
            : "We take it from the savings that earn the least. Your best ones stay untouched."}
      </p>
      <ul className="picks">
        {holdings
          .filter((h) => h.cents)
          // In the order they pay.
          .sort((a, b) => RATES[a.code] - RATES[b.code])
          .map((h) => {
            const used = from.some((x) => x.code === h.code);
            const blocked = viaXlm && h.code === "USDC";
            const pay = pays.get(h.code);
            return (
              <li key={h.code} className={used ? "" : "unused"}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={used}
                  disabled={blocked}
                  onClick={() => toggle(h.code)}
                >
                  <span className="tick">
                    <Icon k="ok" />
                  </span>
                  <Flag code={h.code} />
                  <span className="who">
                    <b>{BOND_TEXT[h.code].name}</b>
                    <small>{RATES[h.code] ? `Earns ${RATES[h.code].toFixed(1)}%` : "Earns nothing"}</small>
                  </span>
                </button>
                {!used ? (
                  <span className="none-of">{blocked ? "Not for XLM" : "Not used"}</span>
                ) : mine ? (
                  <label className="own" id={"own-" + h.code}>
                    <span aria-hidden="true">$</span>
                    <span className="fit" data-v={own[h.code] || "0"}>
                      <input
                        aria-label={"Dollars from " + BOND_TEXT[h.code].name}
                        placeholder="0"
                        value={own[h.code] ?? ""}
                        onChange={(e) => setMine({ ...own, [h.code]: clean(e.target.value) })}
                        {...field(h.code)}
                      />
                    </span>
                  </label>
                ) : pay ? (
                  <span className="sum">{cents(pay)}</span>
                ) : (
                  amount > 0 && <span className="stays">Stays</span>
                )}
              </li>
            );
          })}
      </ul>
      {wrongBonds
        ? problem
        : mine &&
          amount > 0 &&
          parts && (
            <div className="say good" role="status">
              <Icon k="ok" />
              All {cents(cost)} is covered
            </div>
          )}
      <button type="button" className="even" role="checkbox" aria-checked={even} onClick={split}>
        <span className="who">
          <b>Split evenly</b>
          <small>Take the same from each one you tick</small>
        </span>
        <span className="tick">
          <Icon k="ok" />
        </span>
      </button>
      <button
        type="button"
        className="lk"
        onClick={() => {
          setEven(false);
          setMine(mine ? null : own);
        }}
      >
        {mine ? "Choose for me" : "Type my own amounts"}
      </button>
      <p className="fine">
        What the real bonds earn in a year, from their issuers on {RATES_FROM}, before currency moves. Test tokens earn
        nothing.
      </p>
      <CloseButton>Done</CloseButton>
      {touch && typing && typing !== "am" && (
        <Keypad key={typing} here value={own[typing] ?? ""} onChange={(v) => setMine({ ...own, [typing]: v })} />
      )}
    </Dialog>
  );
  const open = (
    <button type="button" className="lk" onClick={() => setDetails(true)}>
      See details
    </button>
  );
  const cut = shows && (
    <Cut
      part={cost}
      of={total}
      them={contact ? `${contact.name} gets` : "They get"}
      gets={viaXlm ? `About ${cents(amount)} in XLM` : cents(amount)}
      keeps={cents(total - cost)}
    />
  );
  const taken = (
    <span id="sm">
      Taken from your savings
      {remote &&
        (typeof fee === "number" ? (
          <>
            , with a fee of <b>{cents(fee)}</b>
          </>
        ) : fee === undefined ? (
          ". Checking the fee…"
        ) : (
          ""
        ))}
    </span>
  );
  const networks = type === "EVM" && (
    <div className="chips" role="group" aria-label="Network" id="net" tabIndex={-1}>
      {EVM.map((x) => (
        <button
          type="button"
          key={x}
          aria-pressed={x === picked}
          aria-label={contact?.networks?.includes(x) ? x + ", saved" : undefined}
          onClick={() => setPicked(x)}
        >
          {contact?.networks?.includes(x) && <Icon k="ok" />}
          {x}
        </button>
      ))}
    </div>
  );
  const memoField = (
    <>
      {asksMemo ? (
        <div className="field">
          <label htmlFor="me">Memo</label>
          <input
            className="in"
            id="me"
            value={memo}
            autoComplete="off"
            aria-describedby="mh"
            onChange={(e) => setMemo(e.target.value)}
          />
          <div className={memoTooLong ? "say bad" : "say"} id="mh">
            {memoTooLong
              ? "A memo can be at most 28 characters."
              : them?.needsMemo
                ? "This wallet needs a memo, so the owner knows the money is yours to place. Ask them for it."
                : "Copy it exactly from the exchange or app that gave it to you."}
          </div>
          {!memo && <ScanButtons what="memo" onRead={scannedMemo} />}
        </div>
      ) : (
        net === "Stellar" &&
        to !== TEST_WALLET &&
        !inside &&
        !wrong && (
          <button type="button" className="lk memo" onClick={() => setShowMemo(true)}>
            Paying to an exchange? Add the memo they gave you
          </button>
        )
      )}
    </>
  );
  const person = (
    <div className="person" ref={wallet} tabIndex={-1} data-to={to}>
      <span className="face">
        {contact || to === TEST_WALLET ? (
          initials(name.replace("Snipbond's", "S").replace("wallet", ""))
        ) : (
          <Icon k="wallet" />
        )}
      </span>
      <span className="who">
        <small>Paying</small>
        <b>{name}</b>
        {!contact && <small className="mono">{longShort(to)}</small>}
      </span>
      <button type="button" className="lk" aria-label="Choose someone else" onClick={() => paste("")}>
        Change
      </button>
    </div>
  );
  const address = (
    <input
      className="in"
      id="to"
      placeholder="Paste their wallet address"
      value={to}
      autoComplete="off"
      spellCheck={false}
      aria-describedby="th"
      aria-invalid={wrong}
      onChange={(e) => typeAddress(e.target.value)}
      onBlur={() => type && setAsWallet(true)}
    />
  );
  /** New people come first: most payments start with an address somebody sent. */
  const slot = (
    <div className="slot">
      {address}
      {!to && (
        <button
          type="button"
          onClick={() =>
            // Browsers ask first, and some refuse. Then the field is ready for the usual way.
            void navigator.clipboard
              ?.readText()
              .then((v) => typeAddress(v))
              .catch(() => document.getElementById("to")?.focus())
          }
        >
          Paste
        </button>
      )}
    </div>
  );
  const others = !to && (
    <div className="others">
      <ScanButtons what="wallet address" onRead={scanned} />
      {contacts.length > 0 && (
        <div className="chips" role="group" aria-label="Saved people">
          {contacts.slice(0, 4).map((c) => (
            <button type="button" key={c.address + c.name} onClick={() => paste(c.address)}>
              <span className="face">{initials(c.name)}</span>
              {c.name}
            </button>
          ))}
        </div>
      )}
      <button type="button" className="lk" onClick={() => paste(TEST_WALLET)}>
        Nobody to pay? Use our test wallet
      </button>
    </div>
  );
  const dialog = order && (
    <PayDialog
      order={order}
      onClose={() => setOrder(null)}
      onWithout={(code) => {
        setOn(from.map((h) => h.code).filter((c) => c !== code));
        setMine(null);
        setOrder(null);
      }}
    />
  );
  const keys = touch && typing === "am" && <Keypad inline={wide && !band} value={text} onChange={setText} />;
  const submit = (
    <button className={missing ? "btn" : "btn a"} disabled={stuck || routing || (!missing && (checking || !parts))}>
      {routing
        ? "Checking the price…"
        : !missing && !stuck && checking
          ? band
            ? "Checking…"
            : "Checking their wallet…"
          : "Continue"}
    </button>
  );
  const input = (
    <span className="fit" data-v={text || "0"}>
      <input
        id="am"
        placeholder="0"
        value={text}
        aria-describedby="ah"
        aria-invalid={!!wrongAmount}
        onChange={(e) => setText(clean(e.target.value))}
        {...field("am")}
      />
    </span>
  );
  /** Long amounts get smaller letters, so the whole number stays in view. */
  const long = { "--n": Math.max(text.length, 1) + 1 } as CSSProperties;
  const quick = (some: number[]) => (
    <div className="quick" role="group" aria-label="Common amounts">
      {some.map((c) => (
        <button type="button" key={c} aria-pressed={amount === c} onClick={() => put(c)}>
          ${c / 100}
        </button>
      ))}
    </div>
  );
  const className = (band ? "band" : "pay") + (touch && typing ? " keys" : "");

  const whom = "Who are you paying?";
  const howMuch = "How much?";
  if (band)
    return (
      <form onSubmit={review} className={className} noValidate>
        <h2 className="hidden">Pay someone</h2>
        <div className="line">
          <div className="to">
            <h3 className="label">{asWallet && type ? whom : <label htmlFor="to">{whom}</label>}</h3>
            {asWallet && type ? person : slot}
          </div>
          <div className="much">
            <h3 className="label">
              <label htmlFor="am">{howMuch}</label>
            </h3>
            <div className="slot" style={long} onClick={() => document.getElementById("am")!.focus()}>
              <span aria-hidden="true">$</span>
              {input}
              <span onClick={(e) => e.stopPropagation()}>{quick(QUICK.slice(1))}</span>
            </div>
          </div>
          {submit}
        </div>
        {networks}
        {(who || wrongAmount || wrongBonds) && (
          <div className="says">
            <div className={wrong ? "say bad" : "say"} id="th" role="status">
              {who}
            </div>
            <div className="say bad" id="ah" role="status">
              {wrongAmount || (!details && wrongBonds)}
            </div>
          </div>
        )}
        {asksMemo && memoField}
        {others}
        {cut && (
          <div className="piece">
            {cut}
            <p>{taken}</p>
            {open}
          </div>
        )}
        {keys}
        {sheet}
        {dialog}
      </form>
    );
  return (
    <form onSubmit={review} className={className} noValidate>
      <section className="card who-gets">
        <h2 className={asWallet && type ? "hidden" : "ask"}>
          {asWallet && type ? whom : <label htmlFor="to">{whom}</label>}
        </h2>
        {asWallet && type ? person : slot}
        {networks}
        <div className={wrong ? "say bad" : "say"} id="th" role="status">
          {who}
        </div>
        {others}
        {memoField}
      </section>
      <section className="card amount">
        <h2 className="ask">
          <label htmlFor="am">{howMuch}</label>
        </h2>
        <div className="money" style={long} onClick={() => document.getElementById("am")!.focus()}>
          <span aria-hidden="true">$</span>
          {input}
        </div>
        <div className={wrongAmount ? "say bad" : "say"} id="ah" role="status">
          {wrongAmount ||
            `${touch && !text && typing !== "am" ? "Tap to type any amount. " : ""}You have ${cents(total)}`}
        </div>
        {quick(QUICK)}
      </section>
      {keys}
      {cut && (
        <section className="card piece" aria-label="What this payment does">
          {cut}
          <div className="foot">
            {taken}
            {open}
          </div>
          {!details && problem}
        </section>
      )}
      <div className="go">{submit}</div>
      {wide && !to && !text && (
        <Again
          onPick={(address, network) => {
            paste(address);
            setPicked(network);
          }}
        />
      )}
      {sheet}
      {dialog}
    </form>
  );
}
