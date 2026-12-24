"use client";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { short } from "@/lib/address";
import { PUBLIC_MARKET } from "@/lib/assets";
import { explain } from "@/lib/pay";
import { connect, createTestAccount, FriendlyError, type Session, type WalletKind } from "@/wallet/session";
import { store } from "@/wallet/store";
import { TestLabel } from "./app";
import { useApp } from "./app-state";
import { Icon } from "./parts";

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
  const trouble = (kinds: WalletKind[]) =>
    error &&
    kinds.includes(error.kind) && (
      <div className="notice" role="alert">
        <p>{error.text}</p>
        <button className="btn" onClick={() => start(error.kind)}>
          Try again
        </button>
      </div>
    );
  const wallet = (kind: WalletKind, name: string, note: string) => (
    <button className="pick" disabled={!!busy} onClick={() => start(kind)}>
      <span>
        <b>{name}</b>
        <small role={busy === kind ? "status" : undefined}>
          {busy === kind ? "Waiting for your approval…" : note}
        </small>
      </span>
      <Icon k="r" />
    </button>
  );
  return (
    <div className="shell gate">
      <header>
        <div className="w">
          <Logo />
          <TestLabel />
        </div>
      </header>
      <main>
        <div className="band">
          <div className="w">
            <h1>Pay people straight from your savings</h1>
            <p>
              Your money stays in bonds until the moment you pay. Snipbond sells just enough, and the other person gets
              dollars.
            </p>
          </div>
        </div>
        <div className="w doors">
          <section>
            <h2>New here?</h2>
            <p>Open a free test account. There is nothing to install and no real money involved.</p>
            {saved.map((s: Session) => (
              <button key={s.address} className="pick" disabled={!!busy} onClick={() => setSession(s)}>
                <span>
                  <b>Continue with your test account</b>
                  <small>{short(s.address)}, saved in this browser</small>
                </span>
                <Icon k="r" />
              </button>
            ))}
            <button className={saved.length ? "btn l" : "btn a l"} disabled={!!busy} onClick={() => start("test")}>
              {busy === "test" ? "Opening your account…" : saved.length ? "Create another test account" : "Create a test account"}
            </button>
            {busy === "test" && (
              <p className="fine" role="status">
                {progress || "This takes about five seconds."}
              </p>
            )}
            {trouble(["test"])}
          </section>
          <section>
            <h2>Have a Stellar wallet?</h2>
            <p>Connect it and you will see what it really holds. Your keys stay in the wallet.</p>
            {wallet("varial", "Varial", "Formerly Freighter. Set it to testnet first.")}
            {wallet("xbull", "xBull", "In the browser and on phones. Set it to testnet first.")}
            {trouble(["varial", "xbull"])}
          </section>
        </div>
      </main>
      <footer className="w">Runs on Stellar testnet. Tokens here have no value.</footer>
    </div>
  );
}
