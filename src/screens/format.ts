import { type Code, labelOf, type Market, type Source } from "../lib/assets";

export const usd = (n: number) =>
  (n < 0 ? "-" : "") +
  "$" +
  Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const cents = (c: number) => usd(c / 100);
export const qty = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 4 });
export const units = (u: bigint) => qty(Number(u) / 1e7);
export const initials = (n: string) =>
  n
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const when = (iso: string) => {
  const day = new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${day}, ${clock(iso)}`;
};
/** "Today", "Yesterday" or "December 24". */
export const dayOf = (iso: string, now = new Date()) => {
  const d = new Date(iso);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ago = Math.round((start(now) - start(d)) / 86_400_000);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric" });
};

/** Plain names come first everywhere. The token code is the small print. */
export const BOND_TEXT: Record<Source, { name: string; icon?: string; about: string }> = {
  USTRY: { name: "US government bonds", icon: "us", about: "Money lent to the US government. Priced in dollars." },
  CETES: {
    name: "Mexican government bonds",
    icon: "mx",
    about: "Money lent to the Mexican government. The value also moves with the peso.",
  },
  TESOURO: {
    name: "Brazilian government bonds",
    icon: "br",
    about: "Money lent to the Brazilian government. The value also moves with the real.",
  },
  GILTS: {
    name: "UK government bonds",
    icon: "uk",
    about: "Money lent to the UK government. The value also moves with the pound.",
  },
  USDY: {
    name: "Ondo dollar token",
    about: "Not a government bond. The real one is backed by US Treasuries and bank deposits.",
  },
  USDC: { name: "Digital dollars", about: "USDC, worth one dollar each. They are ready to spend and earn nothing." },
};
export const nameOfBond = (c: Source) => BOND_TEXT[c].name;
/** The token code, with what kind of test token it is when that matters. */
export const codeText = (m: Market, c: Source) => {
  const label = c === "USDC" ? "" : labelOf(m, c as Code);
  return !label || label === "Official test token" ? c : `${c}, ${label.toLowerCase()}`;
};
export const kinds = (n: number) => (n === 1 ? "1 kind of savings" : `${n} kinds of savings`);
