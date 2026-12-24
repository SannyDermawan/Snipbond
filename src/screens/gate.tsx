"use client";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { PUBLIC_MARKET } from "@/lib/assets";
import { explain } from "@/lib/pay";
import { connect, createTestAccount, FriendlyError, type WalletKind } from "@/wallet/session";
import { useApp } from "./app-state";
import { Icon } from "./parts";

/** Turns any failure into one plain sentence. */
export function sentence(e: unknown) {
  if (e instanceof FriendlyError) return e.message;
  return explain(e).text;
}

export function Gate() {
  const { setSession, setModal } = useApp();
  const [busy, setBusy] = useState<WalletKind | null>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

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
    setError("");
    try {
      if (kind === "test") {
        setSession((await createTestAccount(PUBLIC_MARKET)).session);
      } else {
        setSession(await connect(kind));
      }
      setModal(null);
    } catch (e) {
      setError(sentence(e));
      setBusy(null);
    }
  };
  const option = (kind: WalletKind, title: string, note: string, tile: React.ReactNode, style: React.CSSProperties) => (
    <button data-w={kind} disabled={!!busy} onClick={() => start(kind)}>
      <span className="tk" style={style}>
        {tile}
      </span>
      <span className="who">
        <b>{title}</b>
        <small role={busy === kind ? "status" : undefined}>
          {busy !== kind ? note : kind === "test" ? progress || "Creating and funding…" : "Waiting for approval…"}
        </small>
      </span>
      <Icon k="r" />
    </button>
  );
  return (
    <div className="gate">
      <div className="hd">
        <Logo />
        <span className="nt">Testnet</span>
      </div>
      <div className="mid">
        <h1>Connect to start paying</h1>
        <p className="mu">Your keys stay in your wallet. Snipbond never holds your money.</p>
        <section>
          <h2>I have a wallet</h2>
          <p className="mu">
            Try Snipbond with your own Stellar wallet. Set it to testnet first. No real money is used.
          </p>
          <div className="wl">
            {option("varial", "Varial", "Formerly Freighter", "V", { background: "#5b43d6" })}
            {option("xbull", "xBull", "Browser and mobile", "xB", { background: "#d4452b" })}
          </div>
        </section>
        <section>
          <h2>I don&apos;t have a wallet</h2>
          <p className="mu">
            Try Snipbond with a free practice account. It also runs on testnet, so no real money is used.
          </p>
          <div className="wl">
            {option("test", "Create a test account", "Ready to pay, with test bonds inside", <Icon k="plus" />, {
              background: "var(--ac)",
              color: "#fff",
            })}
          </div>
        </section>
        {error && (
          <p className="hint e" role="alert">
            {error}
          </p>
        )}
      </div>
      <p className="mu" style={{ fontSize: 13 }}>
        Runs on Stellar testnet. Tokens here have no real value.
      </p>
    </div>
  );
}
