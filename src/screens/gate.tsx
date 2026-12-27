"use client";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { type Code, PUBLIC_MARKET } from "@/lib/assets";
import { explain } from "@/lib/pay";
import { addStarter, type AddStep, connect, createTestAccount, FriendlyError, NOT_FOUND, WALLET_NAME, type WalletKind, WRONG_NETWORK } from "@/wallet/session";
import { store } from "@/wallet/store";
import { TestLabel } from "./app";
import { useApp } from "./app-state";
import { BOND_TEXT, nameOfBond } from "./format";
import { Flag, ThemeSwitch } from "./parts";

/** Turns any failure into one plain sentence. */
export function sentence(e: unknown) {
  if (e instanceof FriendlyError) return e.message;
  return explain(e).text;
}

/** Kept while the page loads again, so the wallet is asked without another press. */
const AGAIN = "snipbond.again";
const missing = (short: Code[]) =>
  short.length ? `Our stock of ${short.map(nameOfBond).join(" and ")} is low, so you got less of ${short.length > 1 ? "those" : "that"}.` : "";

export function Gate() {
  const { setSession, setToast } = useApp();
  const [saved] = useState(() => store.accounts());
  const [busy, setBusy] = useState<WalletKind | null>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<{ text: string; kind: WalletKind; reload: boolean } | null>(null);
  const [step, setStep] = useState<AddStep | null>(null);

  // A clone may have to build its own practice market first. Say what is happening meanwhile.
  useEffect(() => {
    if (busy !== "test") return;
    const t = setInterval(async () => {
      const r = await fetch("/api/market")
        .then((x) => x.json())
        .catch(() => null);
      setProgress(r?.progress ?? "");
    }, 1500);
    return () => clearInterval(t);
  }, [busy]);

  const start = async (kind: WalletKind) => {
    setBusy(kind);
    setError(null);
    try {
      if (kind === "test") {
        const { session, short } = await createTestAccount(PUBLIC_MARKET);
        setSession(session);
        return setToast(missing(short));
      }
      const session = await connect(kind);
      let said = "";
      try {
        const short = await addStarter(session, PUBLIC_MARKET, setStep);
        said = short ? missing(short) || "Your free test bonds are here" : "";
      } catch (e) {
        // The wallet is on the wrong network: nothing would work, so stay here and say how to change it.
        if (e instanceof FriendlyError && e.title === WRONG_NETWORK) throw e;
        said = "Connected, without the free test bonds";
      }
      setSession(session);
      setToast(said);
    } catch (e) {
      const reload = e instanceof FriendlyError && e.title === NOT_FOUND;
      setError({ text: sentence(e), kind, reload });
      setBusy(null);
    }
    setStep(null);
  };
  useEffect(() => {
    const kind = sessionStorage.getItem(AGAIN) as WalletKind | null;
    sessionStorage.removeItem(AGAIN);
    if (kind) void start(kind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const wallet = (kind: Exclude<WalletKind, "test">) => (
    <button className="btn w" disabled={!!busy} onClick={() => start(kind)}>
      {WALLET_NAME[kind]}
    </button>
  );
  const [last] = saved;
  return (
    <div className="shell gate">
      <header>
        <Logo />
        <ThemeSwitch />
        <TestLabel />
      </header>
      <main>
        <div className="bare-cards" aria-hidden="true">
          {(["TESOURO", "GILTS", "USDY"] as const).map((c) => (
            <div key={c} className={"bond b-" + c}>
              <Flag code={c} />
              <b>{BOND_TEXT[c].name}</b>
            </div>
          ))}
        </div>
        <h1>
          Pay people straight <br />
          from your savings
        </h1>
        <p>
          Your money stays in bonds until you pay. <br />
          Try it free, with no real money.
        </p>
        <div className="doors">
          {last && (
            <button className="btn a" disabled={!!busy} onClick={() => setSession(last)}>
              Continue with your test account
            </button>
          )}
          <button className={last ? "btn w" : "btn a"} disabled={!!busy} onClick={() => start("test")}>
            {busy === "test" ? "Opening your account…" : last ? "Create another test account" : "Create a test account"}
          </button>
          <div className="or">or connect your Stellar wallet</div>
          <div className="pair">
            {wallet("varial")}
            {wallet("xbull")}
          </div>
          <div className="say" role="status">
            {busy === "test"
              ? progress || "This takes about five seconds."
              : busy
                ? step === "activate"
                  ? "Opening your wallet on testnet…"
                  : step === "approve"
                    ? `One more approval in ${WALLET_NAME[busy]}, so it can hold your free test bonds.`
                    : step === "send"
                      ? "Adding your free test bonds…"
                      : `Waiting for ${WALLET_NAME[busy]}. Approve it there.`
                : error
                  ? null
                  : "Set your wallet to testnet first."}
          </div>
          {error && (
            <div className="notice" role="alert">
              <p>{error.text}</p>
              <button
                className="btn s"
                onClick={() => {
                  if (!error.reload) return void start(error.kind);
                  sessionStorage.setItem(AGAIN, error.kind);
                  location.reload();
                }}
              >
                {error.reload ? "Reload and try again" : "Try again"}
              </button>
              {error.reload && (
                <a className="lk" href="https://varialwallet.com" target="_blank" rel="noreferrer">
                  Get Varial
                </a>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
