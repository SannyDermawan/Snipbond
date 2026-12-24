import type { Session } from "./session";
import type { Code } from "../lib/assets";
import type { Remote } from "../lib/networks";

export type Contact = { name: string; address: string; network?: Remote };
export type Settings = { keep: number; slip: number; from: Code | "ALL" };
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

/** Contacts, settings and the test account live in this browser only. Nothing is sent to us. */
export const store = {
  session: () => read<Session | null>("session", null),
  setSession: (s: Session | null) => write("session", s),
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
};
