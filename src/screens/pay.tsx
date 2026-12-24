"use client";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { kind, networkOf } from "@/lib/address";
import { type Code, CODES, labelOf } from "@/lib/assets";
import { bridgeFee } from "@/lib/circle";
import { parseCents } from "@/lib/money";
import { EVM, isRemote, type Network } from "@/lib/networks";
import { type Part, planSale, type RecipientProblem, recipientProblem } from "@/lib/pay";
import { useApp, useData } from "./app-state";
import { BOND_TEXT, cents, initials, units } from "./format";
import { Flag, Icon, Rows } from "./parts";
import { type Order, PayDialog } from "./pay-dialog";

const RECIPIENT: Record<RecipientProblem, string> = {
  missing: "This Stellar account is not open yet. Ask them to open it first.",
  "no-usdc": "They cannot receive USDC yet. Ask them to add USDC in their wallet.",
  full: "Their wallet has a limit on USDC and cannot take this much.",
};

/** Circle's live fee for a network, in cents. Undefined while loading, null if Circle does not answer. */
function useFee(net: Network | "") {
  const [fee, setFee] = useState<{ net: string; cents: number | null }>();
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
  }, [net]);
  if (!net || net === "Stellar") return 0;
  return fee?.net === net ? fee.cents : undefined;
}

/** Looks up whether a Stellar address can take the payment, half a second after typing stops. */
function useRecipient(to: string, net: Network | "", amount: number, me: string) {
  const [found, setFound] = useState<{ key: string; problem: string }>();
  const key = to + amount;
  useEffect(() => {
    if (net !== "Stellar" || to === me) return;
    let live = true;
    const t = setTimeout(async () => {
      // If the lookup itself fails, the network still refuses a payment that cannot arrive.
      const p = await recipientProblem(to, amount).catch(() => null);
      if (live) setFound({ key, problem: p ? RECIPIENT[p] : "" });
    }, 500);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [to, net, amount, me, key]);
  if (net !== "Stellar") return "";
  if (to === me) return "This is your own address.";
  return found?.key === key ? found.problem : null;
}

export function Pay() {
  const { contacts, settings, prefill, setPrefill, session } = useApp();
  const { holdings, market } = useData();
  const byDefault: Code[] = settings.from === "ALL" ? [] : [settings.from];
  const [to, setTo] = useState(prefill?.to ?? "");
  const [picked, setPicked] = useState(prefill?.network ?? "");
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<Code[]>(prefill?.from.length ? prefill.from : byDefault);
  const [order, setOrder] = useState<Order | null>(null);
  useEffect(() => setPrefill(null), [setPrefill]);

  const type = kind(to);
  const net = networkOf(to, picked);
  const contact = contacts.find((c) => c.address === to && (c.network ?? "") === (type === "EVM" ? picked : ""));
  const amount = parseCents(text);
  const fee = useFee(net);
  const recipient = useRecipient(to, net, amount, session!.address);

  const total = holdings.reduce((t, h) => t + h.cents, 0);
  const used = chosen.length ? holdings.filter((h) => chosen.includes(h.code)) : holdings;
  const available = used.reduce((t, h) => t + h.cents, 0);
  const cost = amount + (fee ?? 0);
  const parts: Part[] | null = useMemo(
    () => planSale(holdings, cost, chosen, settings.slip),
    [holdings, cost, chosen, settings.slip],
  );

  let error = "";
  if (text && !amount) error = "Enter a valid amount.";
  else if (amount && net && isRemote(net) && amount < 100) error = "The minimum for " + net + " is $1.00.";
  else if (!parts)
    error = chosen.length
      ? "Not enough in the bonds you chose. Add another one or pay less."
      : "This is more than you have in savings.";
  else if (amount && settings.keep > 0 && total - cost < settings.keep * 100)
    error = "This would go below the " + cents(settings.keep * 100) + " you always keep.";
  else if (fee === null) error = "Circle did not tell us the fee. We will keep trying.";

  let hint = "Works with Stellar, Solana, Base and four more networks.";
  if (to && !type) hint = "This is not a valid wallet address.";
  else if (to && !net) hint = "This address works on several networks. Choose the one they use.";
  else if (to) hint = recipient || (contact ? contact.name + ", " : "") + net + " address";
  const badAddress = !!to && (!type || !!recipient);
  const ready = amount > 0 && !!net && !error && !!parts && typeof fee === "number" && recipient === "";

  const pays = new Map(amount ? parts?.map((p) => [p.code, p.cents]) : []);
  const toggle = (c: Code) => {
    const next = chosen.includes(c) ? chosen.filter((x) => x !== c) : [...chosen, c];
    // Taking the last one off, or ticking them all, is the same as an even split.
    setChosen(next.length === CODES.length ? [] : next);
  };
  const review = (e?: FormEvent) => {
    e?.preventDefault();
    if (!ready) return;
    setOrder({
      to,
      network: net as Network,
      name: contact?.name,
      cents: amount,
      fee: fee as number,
      parts: parts!,
      chosen,
    });
  };
  const sells =
    parts?.length === 1
      ? units(parts[0].sell) + " " + parts[0].code
      : cents(cost) + " from " + parts?.length + " bonds";
  const remote = !!net && net !== "Stellar";
  return (
    <>
      <h1>Pay</h1>
      <div className="pay">
        <form className="c pd" onSubmit={review}>
          <div className="fd">
            <label htmlFor="to">To</label>
            <input
              className={badAddress ? "in mono bad" : "in mono"}
              id="to"
              placeholder="Paste a wallet address"
              value={to}
              autoComplete="off"
              spellCheck={false}
              aria-describedby="th"
              onChange={(e) => {
                const v = e.target.value.trim();
                setTo(v);
                setPicked(contacts.find((c) => c.address === v)?.network ?? "");
              }}
            />
            <div className={badAddress ? "hint e" : "hint"} id="th" role="status">
              {hint}
            </div>
            <div className="nw" hidden={type !== "EVM"} role="group" aria-label="Network">
              {EVM.map((x) => (
                <button type="button" key={x} aria-pressed={x === picked} onClick={() => setPicked(x)}>
                  {x}
                </button>
              ))}
            </div>
            <div className="qk">
              {contacts.slice(0, 4).map((c) => (
                <button
                  type="button"
                  key={c.address + c.network}
                  onClick={() => {
                    setTo(c.address);
                    setPicked(c.network ?? "");
                    document.getElementById("am")?.focus();
                  }}
                >
                  <span className="av">{initials(c.name)}</span>
                  {c.name}
                </button>
              ))}
            </div>
          </div>
          <div className="fd">
            <label htmlFor="am">
              They receive<span className="mu">Available {cents(available)}</span>
            </label>
            <div className={error ? "amt bad" : "amt"}>
              <input
                id="am"
                inputMode="decimal"
                placeholder="0.00"
                value={text}
                autoComplete="off"
                aria-describedby="ah"
                onChange={(e) => setText(e.target.value.replace(",", ".").trim())}
              />
              <b>USDC</b>
            </div>
            <div className={error ? "hint e" : "hint"} id="ah" role="status">
              {error}
            </div>
          </div>
          <div className="lb fd" style={{ margin: "0 0 8px", fontWeight: 500, fontSize: 14 }} id="pfl">
            Pay from
          </div>
          <div className="pk" role="group" aria-labelledby="pfl">
            <button
              type="button"
              className={chosen.length ? "" : "on"}
              aria-pressed={!chosen.length}
              onClick={() => setChosen([])}
            >
              <span className="ck">
                <Icon k="ok" />
              </span>
              <span className="who">
                <b>Split evenly</b>
                <small>Uses all your bonds</small>
              </span>
              <span className="r">{cents(total)}</span>
            </button>
            <p className="mu por">Or choose one or more</p>
            {holdings.map((h) => {
              const on = chosen.includes(h.code);
              const label = labelOf(market, h.code);
              return (
                <button
                  type="button"
                  key={h.code}
                  className={on ? "on" : ""}
                  aria-pressed={on}
                  disabled={!h.cents}
                  onClick={() => toggle(h.code)}
                >
                  <span className="ck">
                    <Icon k="ok" />
                  </span>
                  <Flag code={h.code} />
                  <span className="who">
                    <b>{BOND_TEXT[h.code].name}</b>
                    <small>{label === "Official test token" ? h.code : h.code + " · " + label}</small>
                  </span>
                  <span className="r">
                    {cents(h.cents)}
                    <small>{pays.get(h.code) ? "Pays " + cents(pays.get(h.code)!) : ""}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </form>
        <div className="c pd" style={{ position: "sticky", top: 88 }}>
          <h2 style={{ marginBottom: 8 }}>Summary</h2>
          <Rows
            id="sm"
            rows={[
              ["They receive", amount ? (amount / 100).toFixed(2) + " USDC" : "–"],
              ["You sell", amount && net && parts?.length ? sells : "–"],
              [
                "Network fee",
                !net
                  ? "–"
                  : !remote
                    ? "Under $0.01"
                    : typeof fee === "number"
                      ? cents(fee)
                      : fee === null
                        ? "–"
                        : "Checking…",
              ],
              ["Arrives in", !net ? "–" : remote ? "About 30 seconds" : "About 5 seconds"],
              ["Left in savings", total < cost ? "–" : cents(net ? total - cost : total)],
            ]}
          />
          <button className="btn a l" style={{ marginTop: 14 }} disabled={!ready} onClick={() => review()}>
            Review payment
          </button>
        </div>
      </div>
      {order && (
        <PayDialog
          order={order}
          onClose={() => setOrder(null)}
          onWithout={(code) => {
            setChosen(
              (chosen.length ? chosen : holdings.filter((h) => h.cents).map((h) => h.code)).filter((c) => c !== code),
            );
            setOrder(null);
          }}
        />
      )}
    </>
  );
}
