/** Colours follow each country's flag. a, b, d: page background. ac: the opposite accent. lb: label on the slice. */
export type BondKey = "us" | "mx" | "br" | "uk" | "usdy";
type Bond = {
  name: string;
  short: string;
  code: string;
  a: string;
  b: string;
  d: string;
  ac: string;
  scissors: "r" | "b";
  lb: string;
  status: string;
  risk: string;
  stripes: [string, string, string];
};
export const BOND: Record<BondKey, Bond> = {
  us: {
    name: "United States",
    short: "US",
    code: "USTRY",
    a: "#2257d6",
    b: "#0e2f86",
    d: "#030a24",
    ac: "#d81f3f",
    scissors: "r",
    lb: "#fff",
    status: "Official test token",
    risk: "Backed by the US government. The price follows US interest rates.",
    stripes: ["#B31942", "#fff", "#0A3161"],
  },
  mx: {
    name: "Mexico",
    short: "Mexico",
    code: "CETES",
    a: "#0b9466",
    b: "#00563a",
    d: "#00140d",
    ac: "#e01a34",
    scissors: "r",
    lb: "#fff",
    status: "Official test token",
    risk: "Backed by the Mexican government. The price also moves with the peso.",
    stripes: ["#006341", "#fff", "#CE1126"],
  },
  br: {
    name: "Brazil",
    short: "Brazil",
    code: "TESOURO",
    a: "#12a63d",
    b: "#006a2c",
    d: "#001807",
    ac: "#2a3fc4",
    scissors: "b",
    lb: "#0b3d1e",
    status: "Official test token",
    risk: "Backed by the Brazilian government. The price also moves with the real.",
    stripes: ["#009440", "#FFCB00", "#009440"],
  },
  uk: {
    name: "United Kingdom",
    short: "UK",
    code: "GILTS",
    a: "#dc1f3c",
    b: "#8c0b22",
    d: "#1f0006",
    ac: "#173fc0",
    scissors: "b",
    lb: "#fff",
    status: "No mainnet market yet",
    risk: "Backed by the UK government. The price also moves with the pound. The real token has no market yet.",
    stripes: ["#012169", "#fff", "#C8102E"],
  },
  usdy: {
    name: "Yield dollars",
    short: "USDY",
    code: "USDY",
    a: "#06a9c4",
    b: "#02627c",
    d: "#001a22",
    ac: "#e01a34",
    scissors: "r",
    lb: "#04323d",
    status: "Practice copy",
    risk: "Not a government bond. A token by Ondo, backed by US Treasuries and bank deposits.",
    stripes: ["#04728f", "#08b9d4", "#04728f"],
  },
};
export const BONDS = Object.entries(BOND) as [BondKey, Bond][];
const img = (n: string) => `/img/${n}.avif`;
/** Pictures used outside the hero. "lock" and "cut" have one version for each bond. */
export const stills: Record<string, string> = {
  us: img("s_us"),
  mx: img("s_mx"),
  br: img("s_br"),
  uk: img("s_uk"),
  usdy: img("s_usdy"),
  cut: img("s_cut"),
  cut_us: img("s_cut"),
  cut_mx: img("s_cut_mx"),
  cut_br: img("s_cut_br"),
  cut_uk: img("s_cut_uk"),
  cut_usdy: img("s_cut_usdy"),
  lock: img("s_lock"),
  lock_us: img("s_lock"),
  lock_mx: img("s_lock_mx"),
  lock_br: img("s_lock_br"),
  lock_uk: img("s_lock_uk"),
  lock_usdy: img("s_lock_usdy"),
  cash: img("s_cash"),
  phone: img("s_phone"),
};
export const NOTE = img("note");
export const PHONE = img("phone");
export const SHADE = img("shade");
export const pad = (k: BondKey) => img(`pad_${k}`);
export const strip = (k: BondKey) => img(`strip_${k}`);
export const scissor = (half: "A" | "B", colour: "r" | "b") => img(`sc${half}_${colour}`);

/** Cents Circle charges to forward USDC, as measured on test networks. The app asks Circle for the live fee. */
export const FEE_CENTS = { Stellar: 0, Solana: 13, Base: 6, Arbitrum: 8, Ethereum: 15, Polygon: 6, Avalanche: 6 };
export type LandingNetwork = keyof typeof FEE_CENTS;
export const NETWORKS = Object.keys(FEE_CENTS) as LandingNetwork[];
