"use client";
import { useCallback, useEffect, useState } from "react";
import { short } from "@/lib/address";
import { getHeld, type Held, HELD_ID, heldStory } from "@/lib/held";
import { collect, connect, type Session, WALLET_NAME, type WalletKind } from "@/wallet/session";
import { store } from "@/wallet/store";
import { usd } from "./format";
import { sentence } from "./gate";
import { ChainLinks, Help, Icon, Rows } from "./parts";
import { Plain } from "./receipt";

type State =
  | { at: "loading" | "offline" | "missing" }
  | { at: "waiting"; held: Held }
  | { at: "gone"; mine: boolean; tx?: string }
  | { at: "done"; held: Held; hash: string };

/** USDC kept on Stellar in someone's name. They approve once here, and need no XLM. */
export function Claim({ id }: { id: string }) {
  const [state, setState] = useState<State>({ at: "loading" });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<{ text: string; again: () => void } | null>(null);
  const load = useCallback(async () => {
    if (!HELD_ID.test(id)) return setState({ at: "missing" });
    try {
      const held = await getHeld(id);
      if (held) return setState({ at: "waiting", held });
      const story = await heldStory(id).catch(() => null);
      if (!story?.takenBy) return setState({ at: "missing" });
      setState({ at: "gone", mine: story.takenBy !== story.from, tx: story.tx });
    } catch {
      setState({ at: "offline" });
    }
  }, [id]);
  useEffect(() => void load(), [load]);

  const take = async (held: Held, get: () => Promise<Session> | Session) => {
    setError(null);
    setBusy("Waiting for your wallet…");
    try {
      const s = await get();
      if (s.address !== held.to)
        throw { wrong: `That wallet is ${short(s.address)}. This money is for ${short(held.to)}. Switch to that account in your wallet.` };
      const hash = await collect(s, id, (step) => setBusy(step === "approve" ? "Approve it in your wallet…" : "Collecting…"));
      setState({ at: "done", held, hash });
    } catch (e) {
      const wrong = (e as { wrong?: string }).wrong;
      setError({ text: wrong ?? sentence(e).replace(" Nothing was sold.", ""), again: () => void take(held, get) });
    }
    setBusy("");
  };
  const wallet = (held: Held, kind: Exclude<WalletKind, "test">) => (
    <button className="pick" disabled={!!busy} onClick={() => void take(held, () => connect(kind))}>
      <span>
        <b>{WALLET_NAME[kind]}</b>
        <small>Set it to testnet first</small>
      </span>
      <Icon k="r" />
    </button>
  );

  if (state.at === "waiting") {
    const { held } = state;
    const mine = store.accounts().find((s) => s.address === held.to);
    return (
      <Plain title={usd(Number(held.amount)) + " is waiting for you"} intro="Someone paid you in USDC, a digital dollar.">
        <Rows
          rows={[
            ["Amount", `${Number(held.amount).toFixed(2)} USDC`],
            [
              "For the wallet",
              <span key="a" className="addr">
                {held.to}
              </span>,
            ],
            ["It costs you", "Nothing"],
          ]}
        />
        <section>
          <h2>Collect it with your wallet</h2>
          <p className="lead">You approve once. After that, USDC reaches this wallet directly.</p>
          {mine && (
            <button className="pick" disabled={!!busy} onClick={() => void take(held, () => mine)}>
              <span>
                <b>Your Snipbond test account</b>
                <small>{short(mine.address)}, saved in this browser</small>
              </span>
              <Icon k="r" />
            </button>
          )}
          {wallet(held, "varial")}
          {wallet(held, "xbull")}
          {busy && <p role="status">{busy}</p>}
          {error && (
            <div className="say bad" role="alert">
              <Help text={error.text} action="Try again" act={error.again} />
            </div>
          )}
          <p className="fine">
            MetaMask cannot approve this yet, because it only signs on Stellar&apos;s real network. Ask the sender to take
            the money back and send XLM instead, which needs no approval.
          </p>
        </section>
      </Plain>
    );
  }
  if (state.at === "done")
    return (
      <Plain title="It is yours" intro={`${usd(Number(state.held.amount))} in USDC is in your wallet.`}>
        <ChainLinks hash={state.hash} />
        <p className="fine">From now on, USDC reaches this wallet without another approval.</p>
      </Plain>
    );
  if (state.at === "gone")
    return (
      <Plain title={state.mine ? "Already collected" : "The sender took this back"}>
        <p className="lead">
          {state.mine ? "The money is in the wallet it was meant for." : "Ask them to send it again if that was a mistake."}
        </p>
        {state.tx && <ChainLinks hash={state.tx} />}
      </Plain>
    );
  return (
    <Plain title={state.at === "loading" ? "Looking for your money…" : "We could not open this"}>
      {state.at === "missing" && (
        <div className="none">
          <p>There is nothing here to collect. Check that you copied the whole link.</p>
          <a className="btn a" href="/app">
            Open Snipbond
          </a>
        </div>
      )}
      {state.at === "offline" && (
        <div className="none">
          <p>We could not reach the test network. The money is safe.</p>
          <button className="btn a" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}
    </Plain>
  );
}
