import { finish, isRefused, outcome } from "../lib/horizon";
import { FriendlyError, type Session, sign, signing } from "./session";
import { type Pending, store } from "./store";

const PREFIX = "snipbond.sending.";
/** Runs `work` while every tab of this browser knows that this payment is being sent. */
export function whileSending<T>(p: Pick<Pending, "sale">, work: () => Promise<T>): Promise<T> {
  if (!navigator.locks) return work();
  return navigator.locks.request(PREFIX + p.sale, { ifAvailable: true }, (lock) => {
    if (!lock) throw new FriendlyError("Already being sent", "This payment is being sent in another tab.");
    return work();
  }) as Promise<T>;
}
/** Payments that really stopped half way. One that is still being sent, here or in another tab, is not among them. */
export async function stopped(address: string): Promise<Pending[]> {
  const held = (await navigator.locks?.query())?.held ?? [];
  return (
    store
      .pending(address)
      .filter((p) => !held.some((l) => l.name === PREFIX + p.sale))
      // Selling and sending together never went out, so there is nothing to continue.
      .filter((p) => p.sent || !p.sales || store.removePending(p.sale))
  );
}
/** Forgets payments that did go through, although this browser never heard back. */
export async function tidy(address: string) {
  for (const p of await stopped(address)) {
    const end = p.sent && (await outcome(p.sent.hash).catch(() => null));
    if (end === "done" || (end && p.sales)) store.removePending(p.sale);
  }
}

/**
 * Hands the dollars of one payment to Circle, at most once. An earlier attempt whose end is unknown is
 * looked up first. Call it inside `whileSending`.
 */
export async function transfer(
  session: Session,
  p: Pending,
  on: { ask: () => void; signed: () => void },
): Promise<string> {
  if (p.sent) {
    if (await finish(p.sent.xdr, p.sent.hash)) {
      store.removePending(p.sale);
      return p.sent.hash;
    }
    if (p.sales) {
      store.removePending(p.sale);
      throw new FriendlyError("It did not go through", "You still have all your bonds. Start the payment again.");
    }
    store.setSent(p.sale);
  }
  on.ask();
  const { buildSend, hashOf, submit } = await signing();
  const signed = await sign(session, await buildSend(p.from, p.to, p.network, p.cents, p.fee, p.sales));
  store.setSent(p.sale, { hash: hashOf(signed), xdr: signed.toXDR() });
  on.signed();
  try {
    const hash = await submit(signed);
    store.removePending(p.sale);
    return hash;
  } catch (e) {
    if (isRefused(e)) p.sales ? store.removePending(p.sale) : store.setSent(p.sale);
    throw e;
  }
}
