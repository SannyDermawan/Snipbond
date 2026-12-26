import type { Source } from "./assets";

/**
 * What the real bonds earn in a year, in percent of their own currency, as their issuers stated it on
 * `RATES_FROM`. Etherfuse for the four governments, Ondo for USDY. Test tokens earn nothing.
 * Used to decide which savings pay first. Dollars in the wallet earn nothing, so they go before any bond.
 */
export const RATES: Record<Source, number> = { USDC: 0, USTRY: 3.7, GILTS: 3.8, USDY: 3.85, CETES: 5.3, TESOURO: 11.8 };
export const RATES_FROM = "26 December 2026";
