import published from "../config/public-market.json";

export const CODES = ["USTRY", "CETES", "TESOURO", "GILTS", "USDY"] as const;
export type Code = (typeof CODES)[number];
export const isCode = (x: unknown): x is Code => CODES.includes(x as Code);
/** What a payment can come from: a bond, or dollars already in the wallet. */
export type Source = Code | "USDC";

export type Token = { code: string; issuer: string };
/** How balances are looked up: "CODE:ISSUER". */
export const keyOf = (t: Token) => `${t.code}:${t.issuer}`;

/** Circle's official USDC on Stellar testnet. The same in every mode. */
export const USDC: Token = {
  code: "USDC",
  issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
};

/**
 * Which tokens count as "USTRY", "CETES" and so on, and who runs the test market.
 * "public" is the fixed list in src/config/public-market.json. "local" only exists on a
 * developer's own machine, when the public test market cannot be reached.
 */
export type Market = {
  mode: "public" | "local";
  maker: string;
  routeIssuer: string;
  issuers: Record<Code, string>;
};
export const PUBLIC_MARKET: Market = { ...published.market, mode: "public" };
export const CONTRACT_ID: string = published.contract;
/** Ours, now and before. Payments through an older one stay readable. */
export const OUR_CONTRACTS: string[] = [published.contract, ...published.earlier];
/** Soroswap's router on testnet. */
export const ROUTER_ID: string = published.router;
/** Bonds with an official pool against USDC there, so one contract call can sell them and send the dollars on. */
export const POOLED: Source[] = ["USTRY", "CETES", "TESOURO"];
export const PUBLIC_SITE: string = published.site;
/** Ours, for people who want to try a payment and have nobody to pay. */
export const TEST_WALLET: string = published.testWallet;

export const assetOf = (m: Market, c: Code): Token => ({ code: c, issuer: m.issuers[c] });
export const routeOf = (m: Market): Token => ({ code: "ROUTE", issuer: m.routeIssuer });
export const sameMarket = (a: Market, b: Market) => a.maker === b.maker && a.routeIssuer === b.routeIssuer;

export const LABEL: Record<Code, string> = {
  USTRY: "Official test token",
  CETES: "Official test token",
  TESOURO: "Official test token",
  GILTS: "No mainnet market yet",
  USDY: "Practice copy",
};
/** In the local fallback every bond is a token we issued ourselves. */
export const labelOf = (m: Market, c: Code) => (m.mode === "local" ? "Practice copy" : LABEL[c]);
