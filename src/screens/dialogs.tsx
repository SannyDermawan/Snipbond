"use client";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { type Code, CODES, PUBLIC_MARKET, PUBLIC_SITE } from "@/lib/assets";
import type { Entry } from "@/lib/history";
import { explorerTx, isNotFound } from "@/lib/horizon";
import { parseCents } from "@/lib/money";
import { REMOTE, type Remote } from "@/lib/networks";
import { addedToday, freeMix, maxAdd } from "@/lib/quotes";
import { type AddStep, addTestBonds, sign, signing, WALLET_NAME } from "@/wallet/session";
import { delivered, isIn, nameOf, recipientOf, useArrival, valueOf } from "./activity";
import { useApp, useData } from "./app-state";
import { BOND_TEXT, cents, codeText, nameOfBond, qty, usd, when } from "./format";
import { sentence } from "./gate";
import { ChainLinks, Dialog, Flag, Help, Out, type RowList, Rows, useClose } from "./parts";

export function AddDialog({ first }: { first: Code | "ALL" }) {
  const { session, setModal, refresh, go } = useApp();
  const { quotes, market } = useData();
  const own = session!.kind !== "test";
  const wallet = WALLET_NAME[session!.kind];
  const [code, setCode] = useState(first);
  const all = code === "ALL";
  const limits = maxAdd(quotes);
  const mix = Object.values(freeMix(quotes));
  const max = all ? 0 : limits[code];
  const suggest = (c: Code | "ALL") => (c === "ALL" ? "" : (limits[c] / 100).toFixed(2));
  const [text, setText] = useState(() => suggest(first));
  const [step, setStep] = useState<AddStep | null>(null);
  const [error, setError] = useState<ReactNode>("");
  const [proof, setProof] = useState("");
  const empty = all ? !mix.length : max < 1;
  /** Free bonds can be added once a day. Better to know that before choosing. */
  const [used, setUsed] = useState(false);
  useEffect(() => {
    let live = true;
    addedToday(market, session!.address).then(
      (u) => live && setUsed(u),
      () => {}, // the server checks it too
    );
    return () => {
      live = false;
    };
  }, [market, session]);

  const pick = (c: Code | "ALL") => {
    setCode(c);
    setText(suggest(c));
    setError("");
  };
  const add = async (e?: FormEvent) => {
    e?.preventDefault();
    const amount = parseCents(text.replace(",", ".").trim());
    if (!all && (amount < 1 || amount > max))
      return setError(
        <Help
          text={`You can add between $0.01 and ${cents(max)} right now.`}
          action={`Use ${cents(max)}`}
          act={() => {
            setText((max / 100).toFixed(2));
            setError("");
          }}
        />,
      );
    setError("");
    try {
      setStep("send");
      const { hash } = await addTestBonds(session!, PUBLIC_MARKET, code, amount, setStep);
      await refresh();
      setProof(hash);
    } catch (x) {
      setError(
        <Help
          text={isNotFound(x) ? "Your account is not open on testnet yet." : sentence(x)}
          action="Try again"
          act={() => void add()}
        />,
      );
    }
    setStep(null);
  };
  if (proof)
    return (
      <Dialog title="Your test bonds are here" onClose={() => setModal(null)} step="done">
        <p className="lead">You can pay someone now. When you do, only what you spend is sold.</p>
        <Out className="btn" href={explorerTx(proof)}>
          View on Stellar
        </Out>
        <div className="stack">
          <button
            className="btn a"
            onClick={() => {
              setModal(null);
              go("pay");
            }}
          >
            Pay someone
          </button>
          <Later />
        </div>
      </Dialog>
    );
  return (
    <Dialog title="Get free test bonds" onClose={() => setModal(null)} lock={!!step} step="add">
      <form onSubmit={add}>
        <p className="lead">
          These are practice tokens on testnet, with no value. On the real network you would bring your own bonds.
        </p>
        <div className="field">
          <label htmlFor="which">Which ones?</label>
          <select
            className="in"
            id="which"
            value={code}
            disabled={!!step}
            onChange={(e) => pick(e.target.value as Code | "ALL")}
          >
            <option value="ALL">
              {mix.length === CODES.length ? "A mix of all five" : `A mix of ${mix.length}`},{" "}
              {cents(mix.reduce((a, b) => a + b, 0))} in all
            </option>
            {CODES.map((c) => (
              <option key={c} value={c}>
                {nameOfBond(c)}
              </option>
            ))}
          </select>
        </div>
        {!all && (
          <div className="field">
            <label htmlFor="aa">Worth how much?</label>
            <div className="in money">
              <span>$</span>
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
            </div>
          </div>
        )}
        <div className={error || empty || used ? "say bad" : "say"} role="status">
          {used ? (
            "You already added free test bonds today. You can add more tomorrow."
          ) : empty ? (
            <Help
              text={
                all
                  ? "Our test market is out of bonds."
                  : `${nameOfBond(code)} are out of stock. They come back as people pay with them.`
              }
              action={all ? undefined : "Get the mix instead"}
              act={() => pick("ALL")}
            />
          ) : (
            error ||
            (own ? `${wallet} will ask you to approve, so it can hold ${all ? "these bonds" : "this bond"}.` : "")
          )}
        </div>
        <button className="btn a" disabled={!!step || empty || used}>
          {!step ? "Add test bonds" : step === "approve" && own ? `Waiting for ${wallet}…` : "Adding…"}
        </button>
      </form>
    </Dialog>
  );
}
const Later = () => (
  <button className="btn" onClick={useClose()}>
    Not now
  </button>
);

export function EntryDialog({ entry }: { entry: Entry }) {
  const { contacts, session, setModal, setPrefill, setToast, refresh, go } = useApp();
  const { holdings, market, quotes } = useData();
  const arrival = useArrival(entry);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { kind, network, sold, hash, saleHash } = entry;
  const to = recipientOf(entry);
  const remote = network === "Stellar" ? null : (network as Remote);
  const value = usd(valueOf(entry, holdings, quotes));
  const site = location.hostname === "localhost" && market.mode === "public" ? PUBLIC_SITE : location.origin;
  const copy = (path: string, said: string) =>
    navigator.clipboard.writeText(site + path).then(
      () => setToast(said),
      () => setToast("Your browser blocked copying"),
    );
  const takeBack = async () => {
    setBusy(true);
    setError("");
    try {
      const { buildTakeBack, submit } = await signing();
      await submit(await sign(session!, await buildTakeBack(session!.address, arrival.id!)));
      await refresh();
      setModal(null);
      setToast(value + " is back in your wallet as USDC");
    } catch (e) {
      setError(sentence(e));
    }
    setBusy(false);
  };
  const rows: RowList = [
    ["Status", arrival.text],
    ...(delivered(entry) && kind !== "unsent"
      ? ([
          [kind === "pay" ? "They got" : "You got", delivered(entry) + (entry.xlm ? `, about ${value} today` : "")],
        ] as RowList)
      : []),
    ["Network", remote ? REMOTE[remote].label : "Stellar testnet"],
  ];
  if (arrival.waiting) rows[1][0] = "Waiting for them";
  return (
    <Dialog
      title={
        kind === "add"
          ? "Test bonds added"
          : kind === "receive"
            ? "You received"
            : kind === "back"
              ? "Taken back"
              : "Payment"
      }
      onClose={() => setModal(null)}
    >
      <div className="big">{(isIn(entry) ? "+" : "-") + value}</div>
      <p className="lead">
        {nameOf(entry, contacts)}, {when(entry.at)}
        {kind === "pay" && <span className="addr">{to}</span>}
      </p>
      <Rows rows={rows} />
      <ChainLinks hash={hash} remote={remote} arrival={arrival.tx} />
      {sold.length > 0 && (
        <>
          <h3>{isIn(entry) ? "What came in" : "Sold from your savings"}</h3>
          <ul className="list">
            {sold.map((s) => (
              <li key={s.code}>
                <Flag code={s.code} />
                <span className="who">
                  <b>{BOND_TEXT[s.code].name}</b>
                  <small>
                    {qty(Number(s.amount))} {codeText(market, s.code)}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {saleHash && (
        <p className="fine">
          The bonds were sold in an earlier transaction. <Out href={explorerTx(saleHash)}>See the sale</Out>
        </p>
      )}
      {kind === "unsent" && (
        <p className="fine">
          The bonds are sold and the dollars are in your wallet as USDC. Home shows Continue sending in the browser that
          started it, or you can pay again from your digital dollars.
        </p>
      )}
      {error && (
        <p className="say bad" role="alert">
          {error}
        </p>
      )}
      <div className="stack">
        {arrival.waiting && (
          <>
            <button className="btn a" onClick={() => void copy("/claim/" + arrival.id, "Link copied")}>
              Copy the link for them
            </button>
            <button className="btn" disabled={busy} onClick={() => void takeBack()}>
              {busy ? "Taking it back…" : "Take it back"}
            </button>
          </>
        )}
        {(kind === "pay" || kind === "unsent") && !arrival.waiting && (
          <div className="pair">
            <button
              className="btn"
              onClick={() => {
                const everything = sold.length >= holdings.filter((h) => h.cents).length;
                setPrefill({
                  to: kind === "pay" ? to : "",
                  network: remote ?? "",
                  from: kind === "unsent" ? ["USDC"] : everything ? [] : sold.map((s) => s.code),
                });
                setModal(null);
                go("pay");
              }}
            >
              {kind === "pay" ? "Pay again" : "Pay with these dollars"}
            </button>
            {kind === "pay" && (
              <button className="btn" onClick={() => void copy("/r/" + hash, "Receipt link copied")}>
                Copy receipt link
              </button>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
