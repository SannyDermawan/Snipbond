# Decisions along the way

Small choices, and why we made them.

## The contract and payments

- **`send` has an extra `owner` value.** Solana pays into a token account, not a wallet. Circle can create that account only if it knows the wallet behind it, so the contract passes it on. Other networks must leave it empty.
- **The price goes through ROUTE.** Testnet is full of old offers. Selling bond to ROUTE to USDC, along one fixed path, means only our offers set the price.
- **Amounts never touch floating point.** Bonds use 7 decimals, Circle uses 6, people type 2. Each step rounds in a known direction and the parts always add up to the total.

## Test accounts and stock

- **The browser makes the key.** The server returns one prepared transaction that opens and fills the account. The browser checks every line in it, signs, and sends. The key never leaves the browser.
- **The ledger is the counter.** Limits need a memory that all servers share. Each grant already is a Stellar transaction, so it carries a coded daily memo and the server counts those. No database, no stored addresses. A clone counts in memory.
- **Small amounts of test bonds.** Few official test tokens exist and faucets are limited, so an account can add free bonds once a day: a mix of $30, or up to $10 of one bond. A new test account starts with $10 each of CETES, TESOURO and USDY, $5 of USTRY and $1 of GILTS, and a wallet gets the same once.
- **A new account starts with test bonds in it.** At first it started empty, and people had to add bonds before they could try a payment. Now they can pay at once. The first line in Activity shows where the bonds came from.
- **A keeper with tight limits.** The testnet pools are small and anyone can trade in them. A job puts a price back a few times a day, but it trades at most $1,000 a day for each bond, stops when somebody keeps pushing the same way, and never sells the last stock. A price that is off is better than an empty market.
- **Tests give back what they took.** Every run of our tests opens real testnet accounts. They return all their test bonds at the end, also after a failure.
- **The free mix is one transaction**, so a connected wallet asks once and not five times.

## The app

- **Paying is the middle of Home.** An early version had the price chart there, and it read like an app that tells you about bonds. The chart moved to Savings.
- **One page to pay.** Who, how much and from which bonds are on the same page, so changing one does not mean going back.
- **Lost requests are asked again.** One dropped request on a phone used to show "We cannot reach the test network". Now reads are repeated a few times, and the message is only for a real outage.
- **Our own number keys on phones.** The system keyboard covers half the page and looks different on every device. Ours leaves the amount in view.
- **XLM when USDC cannot arrive.** We first kept the USDC and sent a link to collect it. People who only want to be paid should not have to do anything, so XLM is now the first offer and the link is the second.
- **The app says which wallet is new and which only has USDC turned off.** They look the same to the sender but the reason is different, and one of them would be a wrong claim.
- **The chart leaves out GILTS.** We have no market history for it, and we do not draw lines we cannot source. A year of old prices is stored in the repo, because they never change, and only newer days are asked for.
- **Disconnecting never loses a test account.** It stays saved in the browser. Only Delete removes it, and that asks first.
- **One wallet library.** Stellar Wallets Kit covers Varial and xBull. It also brings packages for wallets we do not load, which makes the install large and adds audit warnings in code that is never shipped. We kept it because it is the library the ecosystem uses.
- **No network switch.** Testnet's passphrase is the only one in the code.

## Running from a clone

- **A clone asks our public endpoint first** and builds its own market if that fails. Someone trying the project next year should still be able to pay, even if our server is gone.
- **A clone's market says so.** Its bonds are labelled Practice copy, because they are not the issuers' tokens. The app accepts such a market only from a server on the same machine.

## Tests

- **Pictures are compared on Windows.** The approved design was photographed there. Linux draws letters slightly differently, and that alone was enough to fail.
- **Tests that need the network have their own commands**, so `npm test` and CI run without secrets or luck.
- **Wallets are tested twice.** The real Varial and xBull extensions connect and pay in a browser. A stand-in that answers like Varial covers what is hard to cause on purpose, like saying no.

## The README

We read several well-received hackathon READMEs and kept the patterns that helped us understand a project fast:

- one bold sentence first, then a single row of links
- a picture of the product before any explanation
- numbered steps for a judge, short enough to finish in a minute
- a table of transactions that can be opened
- a table that says where to find each judging criterion
- ways to check a claim without a key or an account
- one table for each outside service: what we use from it, and in which file
- a small table of what has been done so far, and a map of the folders
- limits written as plainly as features

The words, pictures and structure here are our own.
