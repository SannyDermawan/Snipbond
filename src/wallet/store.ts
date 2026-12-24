import type { Session } from "./session";
import type { Source } from "../lib/assets";
import type { Remote } from "../lib/networks";

export type Contact = { name: string; address: string; network?: Remote };
export type Theme = "light" | "dark";
export type Settings = { keep: number; slip: number; from: Source | "ALL" };
/** Bonds already sold for a payment to another network whose dollars have not left yet. */
export type Pending = { sale: string; from: string; to: string; network: Remote; cents: number; fee: number };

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
  contacts: () => read<Contact[]>("contacts", []),
  setContacts: (c: Contact[]) => write("contacts", c),
  settings: () => ({ ...DEFAULTS, ...read<Partial<Settings>>("settings", {}) }),
  setSettings: (s: Settings) => write("settings", s),
  pending: (from: string) => read<Pending[]>("pending", []).filter((p) => p.from === from),
  addPending: (p: Pending) => write("pending", [...read<Pending[]>("pending", []), p]),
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
