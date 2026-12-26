"use client";
import { type CSSProperties, type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { kind, networkOf } from "@/lib/address";
import { type Source, TEST_WALLET } from "@/lib/assets";
import { accountInside } from "@/lib/strkey";
import { findContact, inOrder, putContact, startOn } from "@/lib/contacts";
import { bridgeFee } from "@/lib/circle";
import { parseCents } from "@/lib/money";
import { EVM, isRemote, type Network } from "@/lib/networks";
import { lookUp, openingCents, type Part, partsOf, planSale, type Recipient, settle, usable, xlmFor } from "@/lib/pay";
import { signing } from "@/wallet/session";
import { totalOf, useApp, useData } from "./app-state";
import { BOND_TEXT, cents, initials, units } from "./format";
import { nameOf, recipientOf } from "./activity";
import { Keypad } from "./keypad";
import { Flag, Help, Icon, type RowList, Rows, useTouch, useWide } from "./parts";
import { type Order, PayDialog } from "./pay-dialog";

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
  const { holdings, quotes, history } = useData();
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
  /** Dollars someone set for each bond. Null while the picked bonds share the amount equally. */
  const [mine, setMine] = useState<Partial<Record<Source, string>> | null>(null);
  /** On Home the list of bonds stays open after it was opened, until "Split evenly" is pressed again. */
  const [open, setOpen] = useState(false);
  /** The field the big keys type into. */
  const [typing, setTyping] = useState<"am" | Source | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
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
  const every = usable(spendable, []).map((h) => h.code);
  const from = on ? spendable.filter((h) => on.includes(h.code)) : usable(spendable, []);
  const available = totalOf(from);
  const cost = amount + (fee ?? 0);
  /** "Split evenly" follows the ticks: it is on when every bond pays and nobody set the amounts by hand. */
  const isEven = (codes: Source[]) => every.length > 0 && every.every((c) => codes.includes(c));
  const even = !mine && isEven(from.map((h) => h.code));
  const shared = !mine && from.length ? planSale(from, cost, from.map((h) => h.code), settings.slip) : null;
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
      putOwn(
        covered
          ? settle(cost, owns)
          : new Map(planSale(from, cost, from.map((h) => h.code), settings.slip)?.map((p) => [p.code, p.cents])),
      );
    before.current = cost;
  }, [cost]);
  const all = () => {
    setOn(null);
    setMine(null);
  };
  const split = () => {
    setOpen(even);
    if (!even) {
      setOn(from.some((h) => h.code === "USDC") ? [...every, "USDC"] : null);
      return setMine(null);
    }
    setMine(own);
    // On Home the list opens under the form, maybe below the edge of the window.
    if (band) setTimeout(() => document.querySelector(".band")?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 40);
  };
  const toggle = (c: Source) => {
    const now = from.map((h) => h.code);
    const adds = !now.includes(c);
    const next = adds ? [...now, c] : now.filter((x) => x !== c);
    setOpen(true);
    setOn(next);
    if (!mine) return;
    // Ticking the last bond brings the equal shares back. Without a bond, the others pay its part.
    if (adds) return setMine(isEven(next) && c !== "USDC" ? null : { ...mine, [c]: "" });
    const rest = settle(cost, owns.filter((o) => o.code !== c));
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
      <Help text="Our test market cannot pay in XLM right now." action="Use our test wallet" act={() => paste(TEST_WALLET)} />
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
      <Help text={`Circle, which carries dollars to ${remote}, did not tell us its fee.`} action="Ask again" act={retryFee} />
    );
  else if (!from.length) wrongBonds = <Help text="Pick at least one to pay from." action="Use all my bonds" act={all} />;
  else if (amount && cost > available)
    wrongBonds = <Help text={`These hold ${cents(available)}, which is not enough.`} action="Use all my bonds" act={all} />;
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
        text={covered < cost ? `${cents(cost - covered)} still to cover.` : `That is ${cents(covered - cost)} too much.`}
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
    (to === TEST_WALLET ? "Snipbond's test wallet" : them?.opens ? "A new wallet" : net ? "A wallet on " + net : "Their wallet");
  const review = (e?: FormEvent) => {
    e?.preventDefault();
    if (missing) {
      const at = document.getElementById(missing);
      at?.scrollIntoView({ block: "center" });
      return at?.focus();
    }
    if (stuck || checking || !parts || typeof fee !== "number") return;
    (document.activeElement as HTMLElement | null)?.blur();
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
    });
  };
  const shows = amount > 0 && !!net && !wrong && total >= cost;
  const rows: RowList = [
    ...(wide ? ([["You pay", typeof fee === "number" ? cents(cost) : "Checking…"]] as RowList) : []),
    [
      "They get",
      checking && !them && !remote ? "Checking…" : viaXlm ? `${units(xlmUnits)} XLM, about ${cents(amount)}` : `${dollars(amount)} USDC`,
    ],
    ...(wide && !remote ? ([["Network fee", "Under $0.01"]] as RowList) : []),
    ...(remote ? ([["Fee", typeof fee === "number" ? cents(fee) : "Checking…"]] as RowList) : []),
    ["You keep", cents(total - cost)],
  ];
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
      setTimeout(() => box?.scrollIntoView({ block: wide && !band ? "nearest" : "start", behavior: "smooth" }), 60);
    },
    onBlur: () => {
      // A moment later, so that the page does not move away from the finger that is pressing something else.
      setTimeout(() => setTyping((now) => (now === id ? null : now)), 180);
      if (id === "am") amount && put(amount);
      else if (mine && parseCents(own[id] ?? "")) setMine({ ...own, [id]: dollars(parseCents(own[id]!)) });
    },
  });
  const clean = (v: string) => v.replace(",", ".").replace(/[$\s]/g, "");
  const evenBox = (
    <button type="button" className="even" role="checkbox" aria-checked={even} onClick={split}>
      Split evenly
      <span className="tick">
        <Icon k="ok" />
      </span>
    </button>
  );
  const picks = (
    <>
      <ul className="picks">
        {holdings
          .filter((h) => h.cents)
          .map((h) => {
            const used = from.some((x) => x.code === h.code);
            const blocked = viaXlm && h.code === "USDC";
            return (
              <li key={h.code} className={used ? "" : "unused"}>
                <button type="button" role="checkbox" aria-checked={used} disabled={blocked} onClick={() => toggle(h.code)}>
                  <span className="tick">
                    <Icon k="ok" />
                  </span>
                  <Flag code={h.code} />
                  <b>{BOND_TEXT[h.code].name}</b>
                </button>
                {!used ? (
                  <span className="none-of">{blocked ? "Not for XLM" : "Not used"}</span>
                ) : even ? (
                  <span className="sum">{pays.get(h.code) ? cents(pays.get(h.code)!) : ""}</span>
                ) : (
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
                )}
              </li>
            );
          })}
      </ul>
      <div className={wrongBonds ? "say bad" : "say good"} role="status">
        {wrongBonds ||
          (!even && amount > 0 && parts && (
            <>
              <Icon k="ok" />
              All {cents(cost)} is covered
            </>
          ))}
      </div>
    </>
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
        {contact || to === TEST_WALLET ? initials(name.replace("Snipbond's", "S").replace("wallet", "")) : <Icon k="wallet" />}
      </span>
      <span className="who">
        <b>{name}</b>
        <small className="mono">{longShort(to)}</small>
      </span>
      <button type="button" className="x" aria-label="Choose someone else" onClick={() => paste("")}>
        <Icon k="x" />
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
  const keys = touch && typing && (
    <Keypad
      key={typing}
      inline={wide && !band && typing === "am"}
      value={typing === "am" ? text : (own[typing] ?? "")}
      onChange={(v) => (typing === "am" ? setText(v) : setMine({ ...own, [typing]: v }))}
    />
  );
  const submit = (
    <button className="btn a" disabled={stuck || (!missing && (checking || !parts))}>
      {!missing && !stuck && checking ? (band ? "Checking…" : "Checking their wallet…") : "Review payment"}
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

  const listed = open || !even;
  if (band)
    return (
      <form onSubmit={review} className={className} noValidate>
        <div className="head">
          <h2>Pay someone</h2>
          {evenBox}
        </div>
        <div className="line">
          <div className="to">
            {asWallet && type ? (
              <>
                <h3 className="label">Who gets it?</h3>
                {person}
              </>
            ) : (
              <>
                <h3 className="label">
                  <label htmlFor="to">Who gets it?</label>
                </h3>
                <div className="slot">
                  {address}
                  {!to && (
                    <button type="button" onClick={() => paste(TEST_WALLET)}>
                      Use our test wallet
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
          <div className="much">
            <h3 className="label">
              <label htmlFor="am">How much do they get?</label>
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
        {(who || wrongAmount || (!listed && wrongBonds)) && (
          <div className="says">
            <div className={wrong ? "say bad" : "say"} id="th" role="status">
              {who}
            </div>
            <div className="say bad" id="ah" role="status">
              {wrongAmount || (!listed && wrongBonds)}
            </div>
          </div>
        )}
        {asksMemo && memoField}
        {listed && <div className="card from">{picks}</div>}
        {keys}
        {dialog}
      </form>
    );
  return (
    <form onSubmit={review} className={className} noValidate>
      <div className="col">
        <section className="card who-gets">
          <h2 className="label">{asWallet && type ? "Who gets it?" : <label htmlFor="to">Who gets it?</label>}</h2>
          {asWallet && type ? person : address}
          {networks}
          <div className={wrong ? "say bad" : "say"} id="th" role="status">
            {who}
          </div>
          {!to && (
            <div className="chips">
              {contacts.slice(0, 4).map((c) => (
                <button
                  type="button"
                  key={c.address + c.name}
                  onClick={() => paste(c.address)}
                >
                  <span className="face">{initials(c.name)}</span>
                  {c.name}
                </button>
              ))}
              <button type="button" onClick={() => paste(TEST_WALLET)}>
                Nobody to pay? Use our test wallet
              </button>
            </div>
          )}
          {memoField}
        </section>
        <section className="card amount">
          <h2 className="label">
            <label htmlFor="am">How much do they get?</label>
          </h2>
          <div className="money" style={long} onClick={() => document.getElementById("am")!.focus()}>
            <span aria-hidden="true">$</span>
            {input}
            <i aria-hidden="true">
              <Icon k="edit" />
            </i>
          </div>
          <div className={wrongAmount ? "say bad" : "say"} id="ah" role="status">
            {wrongAmount || (touch && typing !== "am" ? "Tap the amount to type your own" : `You have ${cents(total)}`)}
          </div>
          {quick(QUICK)}
        </section>
        {keys}
        {wide && !(touch && typing === "am") && (
          <Again
            onPick={(address, network) => {
              paste(address);
              setPicked(network);
            }}
          />
        )}
      </div>
      <div className="col">
        {total > 0 && (
          <section className="card from" aria-label="Paid from" role="group">
            <div className="head">
              <h2>Paid from</h2>
              {evenBox}
            </div>
            {picks}
          </section>
        )}
        {shows && (
          <section className="card sums">
            <Rows id="sm" rows={rows} />
          </section>
        )}
        <div className="go">{submit}</div>
      </div>
      {dialog}
    </form>
  );
}
