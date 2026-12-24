# Working on Snipbond

Pay from tokenized bonds on Stellar testnet. Next.js app, one Soroban contract, no database.

## Install and run

- Node 22.12 or newer. Nothing else is needed for the app. A recent stable Rust (tested with 1.97) only for the contract tests.
- `npm install`, then `npm run dev`, then open http://localhost:3000/app
- No API key, wallet, faucet or `.env` file is needed.

## Check your work

| Command | What it covers | Needs |
|---|---|---|
| `npm test` | Money maths, splitting, addresses, error texts, history, limits | nothing |
| `npm run typecheck` and `npm run build` | Types and the production build | nothing |
| `cargo test` | The contract | Rust |
| `npm run test:testnet` | Payments with the app's own functions | internet |
| `npm run test:e2e` | Every screen in a real browser, at phone, tablet and computer sizes, against http://localhost:3000 or `BASE_URL` | internet, `npx playwright install chromium`, a running server |

`npm test` must stay free of network calls and secrets. Anything that talks to testnet goes in `tests/testnet` or `tests/e2e`.

## Settings (all optional)

- `MARKET_SECRET`: deployed site only. The testnet key that hands out test bonds. Never commit it.
- `SNIPBOND_PUBLIC_MARKET`: `off` skips the public test market, so the server builds its own.
- `MARKET_KEYS`: path to a key file, only for `npm run market` (set up or reprice the public market).
- `BASE_URL`: address for the end-to-end tests.

## Where things are

- `contracts/snipbond`: the contract that hands USDC to Circle
- `src/lib`: rules with no screen (money, splitting, building and explaining transactions)
- `src/server`: the test market (opening accounts, handing out bonds, limits, the practice copy)
- `src/screens` and `src/wallet`: the app. `pay.tsx` is the whole payment form, on its own page and on Home on large screens.
- `src/app/(landing)` and `src/landing`: the landing page and its animation
- `src/config`: contract, issuers, dated prices and the payments listed as proof

## Rules that must hold

- Testnet only. `src/lib/horizon.ts` has the one network passphrase and there is no switch. The one mainnet address, in `src/lib/candles.ts`, only reads public price history for the chart.
- Money is `bigint` in 7 decimals or whole cents. Never use floating point for an amount.
- `rate` is bonds per dollar. A dollar price is its inverse. Tests cover the direction.
- One bond is one operation, and all of them go in one transaction.
- A payment to another network is two transactions. Never call it one.
- USDY here is a practice copy and GILTS exists on testnet only. Keep both labels.
- A new account starts at $0.00. Test bonds come only from the Add dialog, and every one is labelled.
- Light is the default look, whatever the device prefers. Colours come from the names at the top of `src/app/(app)/app.css`.
- Never say a wallet is new when it only has USDC turned off. `lookUp` in `src/lib/pay.ts` tells them apart.
- A test account's key stays in the browser. The server never sees it.
