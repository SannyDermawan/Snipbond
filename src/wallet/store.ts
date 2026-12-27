import { type Contact, readContacts } from "../lib/contacts";
import type { Session } from "./session";
import type { Source } from "../lib/assets";
import type { Remote } from "../lib/networks";
import type { PoolSale } from "../lib/tx";

export type Theme = "light" | "dark";
export type Settings = { keep: number; slip: number; from: Source | "ALL" };
/**
 * A payment to another network that has not finished leaving. `sale` names it: the transaction that sold the bonds,
 * or a made up name when nothing had to be sold.
 */
export type Pending = {
  sale: string;
  from: string;
  to: string;
  network: Remote;
  cents: number;
  fee: number;
  /** Bonds that are sold in the same transaction. Then nothing is sold unless the dollars leave too. */
  sales?: PoolSale[];
  /** The signed transfer, kept from the moment before it goes out. Sending the same one again can never pay twice. */
  sent?: Sent;
};
export type Sent = { hash: string; xdr: string };

const DEFAULTS: Settings = { keep: 0, slip: 0.5, from: "ALL" };
function read<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(`snipbond.${key}`) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}
const write = (key: string, v: unknown) =>
  v == null ? localStorage.removeItem(`snipbond.${key}`) : localStorage.setItem(`snipbond.${key}`, JSON.stringify(v));

/** Contacts, settings and test accounts live in this browser only. Nothing is sent to us. */
export const store = {
  session: () => read<Session | null>("session", null),
  setSession: (s: Session | null) => write("session", s),
  /** Test accounts made here. They stay when you disconnect, so nothing is lost by switching. */
  accounts: () => read<Session[]>("accounts", []),
  saveAccount: (s: Session) =>
    write("accounts", [s, ...read<Session[]>("accounts", []).filter((x) => x.address !== s.address)]),
  deleteAccount: (address: string) =>
    write(
      "accounts",
      read<Session[]>("accounts", []).filter((x) => x.address !== address),
    ),
  contacts: () => readContacts(read<Contact[]>("contacts", [])),
  setContacts: (c: Contact[]) => write("contacts", c),
  settings: () => ({ ...DEFAULTS, ...read<Partial<Settings>>("settings", {}) }),
  setSettings: (s: Settings) => write("settings", s),
  pending: (from: string) => read<Pending[]>("pending", []).filter((p) => p.from === from),
  addPending: (p: Pending) => write("pending", [...read<Pending[]>("pending", []), p]),
  setSent: (sale: string, sent?: Sent) =>
    write(
      "pending",
      read<Pending[]>("pending", []).map((p) => (p.sale === sale ? { ...p, sent } : p)),
    ),
  removePending: (sale: string) =>
    write(
      "pending",
      read<Pending[]>("pending", []).filter((p) => p.sale !== sale),
    ),
  /** Read by the small script in the page head too, before anything is drawn. */
  theme: () => read<Theme>("theme", "light"),
  setTheme: (t: Theme) => write("theme", t),
  /** Where a payment landed on another network, kept so it is asked only once. */
  arrival: (hash: string) => localStorage.getItem("snipbond.arrived." + hash),
  setArrival: (hash: string, tx: string) => localStorage.setItem("snipbond.arrived." + hash, tx),
};
