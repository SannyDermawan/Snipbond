import type { Code } from "../lib/assets";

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
export const when = (iso: string) => {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${day}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
};
export const plural = (parts: { code: Code }[]) => (parts.length === 1 ? parts[0].code : `${parts.length} bonds`);

export const BOND_TEXT: Record<Code, { name: string; icon?: string; risk: string }> = {
  USTRY: { name: "US Treasury bond", icon: "us", risk: "Issued by the US government. Price in dollars." },
  CETES: {
    name: "Mexican government bond",
    icon: "mx",
    risk: "Issued by the Mexican government. Moves with the peso.",
  },
  TESOURO: {
    name: "Brazilian government bond",
    icon: "br",
    risk: "Issued by the Brazilian government. Moves with the real.",
  },
  GILTS: { name: "UK government bond", icon: "uk", risk: "Issued by the UK government. Moves with the pound." },
  USDY: { name: "Ondo dollar token", risk: "Not a government bond. Backed by US Treasuries and bank deposits." },
};
