import { Asset } from "@stellar/stellar-sdk";
import published from "../config/public-market.json";

export const CODES = ["USTRY", "CETES", "TESOURO", "GILTS", "USDY"] as const;
export type Code = (typeof CODES)[number];
export const isCode = (x: unknown): x is Code => CODES.includes(x as Code);

/** Circle's official USDC on Stellar testnet. The same in every mode. */
export const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");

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
export const PUBLIC_SITE: string = published.site;

export const assetOf = (m: Market, c: Code) => new Asset(c, m.issuers[c]);
export const routeOf = (m: Market) => new Asset("ROUTE", m.routeIssuer);
export const sameMarket = (a: Market, b: Market) => a.maker === b.maker && a.routeIssuer === b.routeIssuer;

export const LABEL: Record<Code, string> = {
  USTRY: "Official test token",
  CETES: "Official test token",
  TESOURO: "Official test token",
  GILTS: "Testnet only",
  USDY: "Practice copy",
};
/** In the local fallback every bond is a token we issued ourselves. */
export const labelOf = (m: Market, c: Code) => (m.mode === "local" ? "Practice copy" : LABEL[c]);
