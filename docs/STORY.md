# Decisions along the way

Small choices, and why we made them.

## The contract and payments

- **`send` has an extra `owner` value.** Solana pays into a token account, not a wallet. Circle can create that account only if it knows the wallet behind it, so the contract passes it on. Other networks must leave it empty.
- **The price goes through ROUTE.** Testnet is full of old offers. Selling bond to ROUTE to USDC, along one fixed path, means only our offers set the price.
- **Amounts never touch floating point.** Bonds use 7 decimals, Circle uses 6, people type 2. Each step rounds in a known direction and the parts always add up to the total.

## Test accounts and stock

- **The browser makes the key.** The server returns one prepared transaction that opens and fills the account. The browser checks every line in it, signs, and sends. The key never leaves the browser.
- **The ledger is the counter.** Limits need a memory that all servers share. Each grant already is a Stellar transaction, so it carries a coded daily memo and the server counts those. No database, no stored addresses. A clone counts in memory.
- **Small amounts of USTRY and CETES.** Few test tokens exist and faucets are limited, so a new account gets $0.30 and $0.04 of them and more of the rest. One request can take at most a twentieth of the stock.
- **Add gives all five at once to an empty wallet**, so it needs one approval instead of five. Later, Add on Home suggests TESOURO, because it has plenty of stock.

## The app

- **The chart leaves out GILTS.** We have no market history for it, and we do not draw lines we cannot source.
- **Disconnecting a test account asks first.** Its key exists in one browser only, so the button says what will be lost.
- **One wallet library.** Stellar Wallets Kit covers Varial and xBull. It also brings packages for wallets we do not load, which makes the install large and adds audit warnings in code that is never shipped. We kept it because it is the library the ecosystem uses.
- **No network switch.** Testnet's passphrase is the only one in the code.

## Running from a clone

- **A clone asks our public endpoint first** and builds its own market if that fails. Someone trying the project next year should still be able to pay, even if our server is gone.
- **A clone's market says so.** Its bonds are labelled Practice copy, because they are not the issuers' tokens. The app accepts such a market only from a server on the same machine.

## Tests

- **Pictures are compared on Windows.** The approved design was photographed there. Linux draws letters slightly differently, and that alone was enough to fail.
- **Tests that need the network have their own commands**, so `npm test` and CI run without secrets or luck.
- **The wallet test uses a stand-in** that answers like the Varial extension. It checks our side only.

## The README

We read several well-received hackathon READMEs and kept the patterns that helped us understand a project fast:

- one bold sentence first, then a single row of links
- a picture of the product before any explanation
- numbered steps for a judge, short enough to finish in a minute
- a table of transactions that can be opened
- a table that says where to find each judging criterion
- ways to check a claim without a key or an account
- limits written as plainly as features

The words, pictures and structure here are our own.
