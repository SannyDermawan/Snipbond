"use client";
import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from "react";
import { kind, networkOf } from "@/lib/address";
import { type Source, TEST_WALLET } from "@/lib/assets";
import { bridgeFee } from "@/lib/circle";
import { parseCents } from "@/lib/money";
import { EVM, isRemote, type Network } from "@/lib/networks";
import { lookUp, openingCents, type Part, planSale, type Recipient, usable, xlmFor } from "@/lib/pay";
import { signing } from "@/wallet/session";
import { totalOf, useApp, useData } from "./app-state";
import { BOND_TEXT, cents, codeText, initials, units } from "./format";
import { Flag, Help, Icon, type RowList, Rows, Strip } from "./parts";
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

export function Pay() {
  const { contacts, settings, session, prefill, setPrefill, setModal, go } = useApp();
  const { holdings, market, quotes } = useData();
  const [to, setTo] = useState(prefill?.to ?? "");
  const [picked, setPicked] = useState(prefill?.network ?? "");
  const [text, setText] = useState("");
  const [memo, setMemo] = useState("");
  const [showMemo, setShowMemo] = useState(false);
  const [chosen, setChosen] = useState<Source[]>(() =>
    prefill?.from.length ? prefill.from : settings.from === "ALL" ? [] : [settings.from],
  );
  const [order, setOrder] = useState<Order | null>(null);
  useEffect(() => {
    setPrefill(null);
    // The signing code is large. Fetch it while the person is typing.
    const t = setTimeout(() => void signing(), 1200);
    return () => clearTimeout(t);
  }, [setPrefill]);

  const type = kind(to);
  const net = networkOf(to, picked);
  const remote = isRemote(net) ? net : null;
  const contact = contacts.find((c) => c.address === to && (c.network ?? "") === (type === "EVM" ? picked : ""));
  const amount = parseCents(text);
  const [fee, retryFee] = useFee(net);
  const found = useRecipient(to, net, amount);
  const them = found.is === "failed" ? undefined : found.is;
  const xlm = quotes.xlm;
  const viaXlm = !remote && them?.gets === "XLM";

  const total = totalOf(holdings);
  // Dollars already in the wallet cannot be turned into XLM, so bonds pay for that.
  const spendable = viaXlm ? holdings.filter((h) => h.code !== "USDC") : holdings;
  const available = totalOf(usable(spendable, chosen));
  const cost = amount + (fee ?? 0);
  const parts: Part[] | null = useMemo(
    () => planSale(spendable, cost, chosen, settings.slip),
    [holdings, viaXlm, cost, chosen, settings.slip],
  );
  const xlmUnits = xlm && parts ? parts.reduce((t, p) => t + xlmFor(p.cents, xlm.rate), 0n) : 0n;
  const put = (c: number) => setText((c / 100).toFixed(2));
  const paste = (address: string) => {
    setTo(address);
    setPicked(contacts.find((c) => c.address === address)?.network ?? "");
    setMemo("");
    setShowMemo(false);
  };

  let trouble: ReactNode = null;
  if (text && !amount) trouble = <Help text="Type an amount in dollars and cents, like 5 or 12.50." />;
  else if (amount && remote && amount < 100)
    trouble = <Help text={`Payments to ${remote} start at $1.00.`} action="Make it $1.00" act={() => put(100)} />;
  else if (amount && viaXlm && !xlm)
    trouble = <Help text="Our test market cannot pay in XLM right now." action="Use our test wallet" act={() => paste(TEST_WALLET)} />;
  else if (amount && viaXlm && them.opens && amount < openingCents(xlm!.rate)) {
    const least = openingCents(xlm!.rate);
    trouble = (
      <Help
        text={`This wallet is new. Stellar only opens a wallet that holds at least 1 XLM, which is about ${cents(least)}.`}
        action={`Make it ${cents(least)}`}
        act={() => put(least)}
      />
    );
  } else if (!parts) {
    const all = totalOf(usable(spendable, []));
    if (chosen.length && all >= cost)
      trouble = (
        <Help
          text={`The savings you picked hold ${cents(available)}.`}
          action="Use all my bonds"
          act={() => setChosen([])}
        />
      );
    else if (all - (fee ?? 0) > (remote ? 99 : 0))
      trouble = (
        <Help
          text={`You have ${cents(all)} to pay with${fee ? ", and the fee comes out of that too" : ""}.`}
          action={`Pay ${cents(all - (fee ?? 0))}`}
          act={() => {
            setChosen([]);
            put(all - (fee ?? 0));
          }}
        />
      );
    else
      trouble = (
        <Help text="You have no savings to pay with yet." action="Get free test bonds" act={() => setModal({ kind: "add", code: "ALL" })} />
      );
  } else if (amount && settings.keep > 0 && total - cost < settings.keep * 100)
    trouble = (
      <Help
        text={`You asked us to always keep ${cents(settings.keep * 100)}. This payment would go below that.`}
        action="Change that"
        act={() => go("settings")}
      />
    );
  else if (fee === null)
    trouble = <Help text={`Circle, which carries dollars to ${remote}, did not tell us its fee.`} action="Ask again" act={retryFee} />;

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
  } else if (to === session!.address) {
    wrong = true;
    who = <Help text="This is your own address." action="Use our test wallet" act={() => paste(TEST_WALLET)} />;
  } else if (to && !net) who = "This address works on several networks. Which one do they use?";
  else if (found.is === "failed") {
    wrong = true;
    who = <Help text="We could not look up this address." action="Try again" act={found.retry} />;
  } else if (net === "Stellar" && !them) who = "Looking up this wallet…";
  else if (to === TEST_WALLET) who = "Our own test wallet on Stellar. Use it to see how a payment works.";
  else if (net) who = (contact ? contact.name + ", on " : "A wallet on ") + net;

  const memoTooLong = new TextEncoder().encode(memo).length > 28;
  const memoMissing = !remote && !!them?.needsMemo && !memo;
  const asksMemo = net === "Stellar" && (showMemo || !!them?.needsMemo);
  const ready =
    amount > 0 &&
    !!net &&
    !trouble &&
    !wrong &&
    !!parts &&
    typeof fee === "number" &&
    (!!remote || (!!them && found.fresh)) &&
    !memoMissing &&
    !memoTooLong;

  const pays = new Map(amount ? parts?.map((p) => [p.code, p.cents]) : []);
  const toggle = (c: Source) => setChosen(chosen.includes(c) ? chosen.filter((x) => x !== c) : [...chosen, c]);
  const review = (e?: FormEvent) => {
    e?.preventDefault();
    if (!ready) return;
    setOrder({
      to,
      network: net as Network,
      name: contact?.name ?? (to === TEST_WALLET ? "Our test wallet" : undefined),
      way: remote ? "bridge" : viaXlm ? "xlm" : "usdc",
      opens: !!them?.opens,
      xlm: viaXlm ? { rate: xlm!.rate, units: xlmUnits } : undefined,
      memo: asksMemo ? memo : "",
      cents: amount,
      fee: fee as number,
      parts: parts!,
    });
  };
  const get = !amount ? "–" : viaXlm ? `${units(xlmUnits)} XLM, about ${cents(amount)}` : `${(amount / 100).toFixed(2)} USDC`;
  const rows: RowList = [
    ["You pay", amount && typeof fee === "number" ? cents(cost) : "–"],
    ["They get", net ? get : "–"],
    [
      "Fee, included in what you pay",
      !net ? "–" : !remote ? "Under $0.01" : typeof fee === "number" ? cents(fee) : fee === null ? "–" : "Checking…",
    ],
    ["Arrives in", !net ? "–" : remote ? "About 30 seconds" : "About 5 seconds"],
    ["You keep", total < cost ? "–" : cents(total - cost)],
  ];
  if (!remote) rows[2][0] = "Network fee";
  const from = usable(spendable, chosen).filter((h) => h.cents);
  return (
    <form onSubmit={review}>
      <div className="band">
        <div className="w hero">
          <h1 className="quiet">
            <label htmlFor="am">How much do they get?</label>
          </h1>
          <div className="amount">
            <span aria-hidden="true">$</span>
            <input
              id="am"
              inputMode="decimal"
              placeholder="0.00"
              value={text}
              autoComplete="off"
              aria-describedby="ah"
              aria-invalid={!!trouble}
              onChange={(e) => setText(e.target.value.replace(",", ".").trim())}
            />
          </div>
          <div className="say" id="ah" role="status">
            {trouble || `You have ${cents(available)} to pay with.`}
          </div>
          <Strip holdings={holdings} cut={total && amount && parts ? cost / total : 0} />
        </div>
      </div>
      <div className="w page two">
        <div>
          <section>
            <h2>
              <label htmlFor="to">Who gets it?</label>
            </h2>
            <input
              className="in addr"
              id="to"
              placeholder="Paste their wallet address"
              value={to}
              autoComplete="off"
              spellCheck={false}
              aria-describedby="th"
              aria-invalid={wrong}
              onChange={(e) => paste(e.target.value.trim())}
            />
            <div className={wrong ? "say bad" : "say"} id="th" role="status">
              {who ?? "Stellar, Solana, Base, Arbitrum, Ethereum, Polygon and Avalanche addresses all work."}
            </div>
            {type === "EVM" && (
              <div className="chips" role="group" aria-label="Network">
                {EVM.map((x) => (
                  <button type="button" key={x} aria-pressed={x === picked} onClick={() => setPicked(x)}>
                    {x}
                  </button>
                ))}
              </div>
            )}
            {!to && (
              <div className="chips">
                {contacts.slice(0, 4).map((c) => (
                  <button
                    type="button"
                    key={c.address + c.network}
                    onClick={() => {
                      paste(c.address);
                      setPicked(c.network ?? "");
                    }}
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
            {viaXlm && !trouble && (
              <p className="tell">
                {them.opens ? "This wallet is new to Stellar and" : "This wallet"} can&apos;t receive USDC yet, so they would
                get XLM of the same value. We will ask you first.
              </p>
            )}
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
              net === "Stellar" && (
                <button type="button" className="lk memo" onClick={() => setShowMemo(true)}>
                  Paying to an exchange? Add the memo they gave you
                </button>
              )
            )}
          </section>
          <section>
            <details className="from">
              <summary>
                <span className="who">
                  <h2>What pays for it</h2>
                  <small>
                    {chosen.length
                      ? from.map((h) => BOND_TEXT[h.code].name).join(" and ") || "Nothing picked yet"
                      : "A little of each bond, in equal parts"}
                  </small>
                </span>
                <span className="lk">Change</span>
              </summary>
              <div className="list picks" role="group" aria-label="Pay from">
                <button type="button" aria-pressed={!chosen.length} onClick={() => setChosen([])}>
                  <span className="tick">
                    <Icon k="ok" />
                  </span>
                  <span className="who">
                    <b>All my bonds</b>
                    <small>Equal parts, so your mix stays the same</small>
                  </span>
                </button>
                {holdings
                  .filter((h) => h.cents)
                  .map((h) => (
                    <button
                      type="button"
                      key={h.code}
                      aria-pressed={chosen.includes(h.code)}
                      disabled={viaXlm && h.code === "USDC"}
                      onClick={() => toggle(h.code)}
                    >
                      <span className="tick">
                        <Icon k="ok" />
                      </span>
                      <Flag code={h.code} />
                      <span className="who">
                        <b>{BOND_TEXT[h.code].name}</b>
                        <small>
                          {viaXlm && h.code === "USDC" ? "Cannot be sent as XLM" : codeText(market, h.code)}
                        </small>
                      </span>
                      <span className="sum">
                        {cents(h.cents)}
                        <small>{pays.get(h.code) ? "pays " + cents(pays.get(h.code)!) : ""}</small>
                      </span>
                    </button>
                  ))}
              </div>
            </details>
          </section>
        </div>
        <section className="bill">
          <h2>Before you pay</h2>
          <Rows id="sm" rows={rows} />
          {viaXlm && <p className="fine">The price of XLM moves, so it can be worth a little more or less later.</p>}
          <button className="btn a l" disabled={!ready}>
            Review payment
          </button>
          {!ready && !trouble && !wrong && (
            <p className="fine">
              {!amount
                ? "Type an amount first."
                : !to
                  ? "Add the other person's address."
                  : memoMissing
                    ? "Add the memo first."
                    : to && !net
                      ? "Choose their network."
                      : "One moment…"}
            </p>
          )}
        </section>
      </div>
      {order && (
        <PayDialog
          order={order}
          onClose={() => setOrder(null)}
          onWithout={(code) => {
            setChosen(from.map((h) => h.code).filter((c) => c !== code));
            setOrder(null);
          }}
        />
      )}
    </form>
  );
}
