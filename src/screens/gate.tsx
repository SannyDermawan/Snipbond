"use client";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { PUBLIC_MARKET } from "@/lib/assets";
import { explain } from "@/lib/pay";
import { connect, createTestAccount, FriendlyError, WALLET_NAME, type WalletKind } from "@/wallet/session";
import { store } from "@/wallet/store";
import { TestLabel } from "./app";
import { useApp } from "./app-state";
import { BOND_TEXT } from "./format";
import { Flag, ThemeSwitch } from "./parts";

/** Turns any failure into one plain sentence. */
export function sentence(e: unknown) {
  if (e instanceof FriendlyError) return e.message;
  return explain(e).text;
}

export function Gate() {
  const { setSession } = useApp();
  const [saved] = useState(() => store.accounts());
  const [busy, setBusy] = useState<WalletKind | null>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<{ text: string; kind: WalletKind } | null>(null);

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
      setSession(kind === "test" ? await createTestAccount(PUBLIC_MARKET) : await connect(kind));
    } catch (e) {
      setError({ text: sentence(e), kind });
      setBusy(null);
    }
  };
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
                ? `Waiting for ${WALLET_NAME[busy]}. Approve it there.`
                : error
                  ? null
                  : "Set your wallet to testnet first."}
          </div>
          {error && (
            <div className="notice" role="alert">
              <p>{error.text}</p>
              <button className="btn s" onClick={() => start(error.kind)}>
                Try again
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
