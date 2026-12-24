# Snipbond

**Pay straight from your bond savings. Snipbond sells only what you spend, sends USDC to 7 networks, and leaves the rest earning. No loan.**

[Open the app](https://snipbond.vercel.app) · [Contract on testnet](https://stellar.expert/explorer/testnet/contract/CDVUJU335HMT2UHFTUMOBSUTTOOUW7SQA6VKDSO6AYEP3CI4MEVVIRVI) · [Test payments](#proof-on-testnet)

![CI](https://github.com/SannyDermawan/snipbond/actions/workflows/ci.yml/badge.svg)

[![Scissors cut a $5 strip from a US savings bond, next to a phone waiting for the payment](docs/images/hero.webp)](https://snipbond.vercel.app)

Built for Stellar Hacks: Full Orbit. It runs on Stellar testnet with test tokens that have no value.

## Run it

You need [Node.js 22.12 or newer](https://nodejs.org) and an internet connection. Nothing else: no API key, no `.env` file, no wallet, no faucet, no Rust, no Docker.

```bash
git clone https://github.com/SannyDermawan/snipbond.git
cd snipbond
npm install
npm run dev
```

Open http://localhost:3000/app, press **Create a test account**, then pay.

Measured from a fresh clone on GitHub's hosted machines, 24 December 2026, with no settings and no secrets:

| | Linux | Windows |
|---|---|---|
| `npm install` | 22 to 34 seconds | 49 to 104 seconds |
| First page after `npm run dev` | 6 to 9 seconds | 6 to 12 seconds |
| Test account ready | 8 seconds | 9 to 10 seconds |
| Test account ready when your copy builds its own market | 23 seconds | 21 to 29 seconds |
| $5 payment | 4 seconds | 3 to 4 seconds |

If our public test market is down, over its limit or out of stock, your copy builds its own market on testnet and carries on. The screen shows each step, and every bond is then labelled **Practice copy**.

## Try it in one minute

1. Open [snipbond.vercel.app/app](https://snipbond.vercel.app/app) and press **Create a test account**. It opens in about 5 to 10 seconds with five kinds of test bonds inside.
2. Press **Pay**. Paste any testnet wallet that accepts USDC, for example `GCPBEK7OL5BN4URW6YVYDUYJ2I32QYF3Y6D2JCTMYPGORLFPOQO4WKGN`, and type `5`.
3. Look at the split. Each bond pays an equal share, or tick the ones you want to use.
4. Press **Review payment**, then **Confirm and pay**. It takes about 5 seconds.
5. Open **View receipt**. The page reads the payment from Stellar itself, and links to the public record.

| Your savings | The payment |
|---|---|
| ![Home screen with total savings, a price chart and five bonds](docs/images/app-home.webp) | ![Review screen with every bond sold, the most that can be sold, the fee and what is left](docs/images/app-review.webp) |

## The problem

People already [use digital dollars as savings and as pay](https://www.theblock.co/news/markets/2026-02-17-cryptos-300-billion-stablecoin-supply-is-increasingly-used-as-everyday-money-global-study-finds-390057). But dollars sitting in your own wallet earn nothing by default. The Block estimates that holders give up [about $12 billion a year](https://www.theblock.co/newsletters/tokenization-briefing/2026-09-24-stablecoin-holders-are-foregoing-12-billion-a-year-in-yield-heres-why-416286), and a US law passed in 2025 [bars issuers from paying interest](https://www.everycrsreport.com/reports/IF13174.html) to people for holding them.

Tokenized government bonds do earn. The catch is spending them. Few people accept a bond as payment, so you sell first, wait, then send. Cashing out with an issuer can still mean [waiting for office hours](https://www.ecb.europa.eu/press/financial-stability-publications/macroprudential-bulletin/html/ecb.mpbu202604_04.en.html). Billions in tokenized assets sit on Stellar, yet [most are not actively traded](https://247wallst.com/investing/cryptocurrency/2026/09/25/stellar-now-hosts-2-75-billion-in-tokenized-real-world-assets-what-does-it-mean-for-xlm-holders/). Idle money is not only a crypto habit either: UK savers miss [around £12 billion a year](https://www.hl.co.uk/news/hl-analysis-inactivity-costs-uk-savers-billions-in-missed-interest-each-year) in low-rate bank accounts.

So people keep extra dollars aside "just in case", and that money earns nothing.

**Who it is for first:** freelancers and small business owners who are paid in USDC and pay others a few times a month. That people like this want Snipbond is our assumption. We have not proven it yet.

## How Snipbond solves it

Snipbond joins the sale and the payment. Type $5, approve, and it sells $5 of your bonds and delivers USDC. The rest stays invested. There is no loan.

| You hold $120 in bonds and owe $5 | Without Snipbond | With Snipbond |
|---|---|---|
| Steps | Sell bonds, wait for USDC, then send | Type $5, check, approve |
| Approvals to pay on Stellar | At least 2 | 1 |
| They receive | USDC | Exactly 5.00 USDC |
| Money that stops earning | What you sold, often rounded up | The payment and the cost of the sale |
| The price jumps halfway | You may end up short | It is cancelled and you keep your bonds |

**Where do I buy bonds?** From the issuer or on the Stellar market. Snipbond lets you spend them. To try it today, the app gives you free test bonds.

## Features, and why each one exists

| Feature | Why it is there |
|---|---|
| One-click test account | Most people who try this have no wallet and no test tokens. |
| Connect Varial or xBull | Your money stays in your own wallet. Snipbond never holds it. |
| Add free test bonds | You need bonds before you can try a payment. On testnet there is nothing to buy. |
| Pay a Stellar address | The sale and the payment are one transaction, so it can never stop halfway. |
| Pay on 6 more networks | The other person may not use Stellar. They press nothing and need no gas token. |
| Five kinds of savings | People differ in risk and currency: US, Mexican, Brazilian and UK bonds, and a dollar token. |
| Split evenly, or pick | Your mix stays balanced instead of draining one bond. |
| Full breakdown first | You see what is sold, the most that can be sold, the fee and what is left before you approve. |
| 0.5% price limit | Prices move while you read. Past the limit nothing is sold. You can change it from 0.1% to 5%. |
| Optional minimum | Some people want savings that payments cannot touch. It starts at 0, so nothing needs setting up. |
| Contacts and pay again | Most people pay the same few people. Long addresses are easy to copy wrong. |
| Activity and CSV | Freelancers need records for their books. |
| Public receipt | The other person can check a payment without installing anything. |
| Continue sending | A payment to another network has two steps. If it stops between them, you see where your money is and finish it. |

## Proof on testnet

Contract: [`CDVUJU335HMT2UHFTUMOBSUTTOOUW7SQA6VKDSO6AYEP3CI4MEVVIRVI`](https://stellar.expert/explorer/testnet/contract/CDVUJU335HMT2UHFTUMOBSUTTOOUW7SQA6VKDSO6AYEP3CI4MEVVIRVI)

These payments were made with the deployed app on 24 December 2026. Each amount is what arrived.

**On Stellar, one transaction each**

| Paid from | Received | Stellar record |
|---|---|---|
| US Treasury bond (USTRY) | 0.10 USDC | [`86e97191`](https://stellar.expert/explorer/testnet/tx/86e9719183c118a32383cd04c747158d47e223cbfc82f1194a6d56261362f7d4) |
| Mexican government bond (CETES) | 0.02 USDC | [`d6bd2ad2`](https://stellar.expert/explorer/testnet/tx/d6bd2ad28855a56757281dd2070410989e8d8a6f449f4e23ee9741e41b996755) |
| Brazilian government bond (TESOURO) | 1.00 USDC | [`54c35d5c`](https://stellar.expert/explorer/testnet/tx/54c35d5cf5b0e1a22424b54d9566e77c596fc25ff6dea16976210479bd68044e) |
| UK government bond (GILTS) | 1.00 USDC | [`d402751e`](https://stellar.expert/explorer/testnet/tx/d402751ebf8e5521a86d2309eabf7ffeed2e5a14b458a701a7b2f32e00d1b258) |
| Ondo dollar token (USDY, practice copy) | 1.00 USDC | [`67db127f`](https://stellar.expert/explorer/testnet/tx/67db127f04dd6fac93b3245f41b2d636105be50328a11a3852fa71d56fe4a438) |
| All five, split evenly | 5.00 USDC | [`b9f8ad83`](https://stellar.expert/explorer/testnet/tx/b9f8ad83d9c9466039cd379d4693abb8cd95c00c11852b0af799882fe009caf7) |

**On other networks: the sale, the transfer, and the arrival**

| Arrived on | Paid from | Received | Sale | Transfer | Arrival |
|---|---|---|---|---|---|
| Solana | Five bonds, split evenly | 1.00 USDC | [`f8450d77`](https://stellar.expert/explorer/testnet/tx/f8450d774c5f51e6f95697e8ac0dbc9c76ec7134ed168c2e95503b542fef1c74) | [`7c5d904e`](https://stellar.expert/explorer/testnet/tx/7c5d904eeee9618bd326702be611098bbae168aaaa757903d47ba54171b4e25b) | [`44Bn9Lvv`](https://explorer.solana.com/tx/44Bn9LvvLsp98zqWkDyYvtrg3iVJH1A39DSwnpfseexrCxw8B9TLpg4aWAm6bqwpqySWGuBMjBMXmS1H5L6mfkQv?cluster=devnet) |
| Base | Three bonds, split evenly | 1.00 USDC | [`24fe9993`](https://stellar.expert/explorer/testnet/tx/24fe9993274deba637c1c00a22b4510568f8665d34d5808ebb15fbe250dc1b1e) | [`97614c6d`](https://stellar.expert/explorer/testnet/tx/97614c6d93ebeae43b5ca91820741d34440e205a2a14d420cc5d2ca560e409df) | [`0xb13fab`](https://sepolia.basescan.org/tx/0xb13fab19a6717ed0906161536fe8318227759776327e33f35b54cb77cd3f487b) |
| Arbitrum | Three bonds, split evenly | 1.00 USDC | [`b5c41875`](https://stellar.expert/explorer/testnet/tx/b5c41875f37bdc75f9064efa457c2b77afc2c5a02a2b27652eee71cb10d822aa) | [`c801126b`](https://stellar.expert/explorer/testnet/tx/c801126b6c7cedc0997125bbd1b569cc8ba62c5ff55a9d5df622cee84627766f) | [`0xcf8c2e`](https://sepolia.arbiscan.io/tx/0xcf8c2e283f969f5ec263b7e4dac978b15074bc90c860c66bf542ddba79985214) |
| Ethereum | Three bonds, split evenly | 1.00 USDC | [`632c07b4`](https://stellar.expert/explorer/testnet/tx/632c07b4f68418016eb53e1ece07a0f5a0d95b60555696d2c2e68ef55b4ff8f3) | [`e10b95ae`](https://stellar.expert/explorer/testnet/tx/e10b95ae6cff5ff97ddff7988e8e0daa12d2887bc931de2b8fdad782fcacabbc) | [`0x3679c0`](https://sepolia.etherscan.io/tx/0x3679c0898289f55f590f2b807e0c78afdb44f1e47ed93c3d943ea9e36efcad21) |
| Polygon | Three bonds, split evenly | 1.00 USDC | [`56281ac1`](https://stellar.expert/explorer/testnet/tx/56281ac10d589c02d8790b208878257ce1f0faecdce3c017b419394e7e18007b) | [`a4c154ab`](https://stellar.expert/explorer/testnet/tx/a4c154ab4b1c9126230ee79bb93fe312bb889a98a33114d04ba8024cebb08126) | [`0x2ea994`](https://amoy.polygonscan.com/tx/0x2ea994e74006cc8024a49a5f5e7a65e754ffc1c39da7c9f6663514e4a4af54eb) |
| Avalanche | Three bonds, split evenly | 1.00 USDC | [`15d184d9`](https://stellar.expert/explorer/testnet/tx/15d184d95b80bdbdcfde2c7b9f70572dc074da9cb1796c0fcca145366f06d698) | [`474ac3ea`](https://stellar.expert/explorer/testnet/tx/474ac3ea8bd3e97b7b589afb09359c2668d905c37bfeb371e6ffef3329690dd2) | [`0x251e04`](https://testnet.snowtrace.io/tx/0x251e0455f9573850d6561178feb6b64283c9e8d088b2222a2359ead05de41ad2) |

## Where to look for each judging criterion

| Criterion | Where |
|---|---|
| Working product | The [live app](https://snipbond.vercel.app/app), the payments above, and [test market stock](https://snipbond.vercel.app/status) |
| Innovation | [How it works](#how-it-works): a bond sale sized to the payment, and one contract call to six other networks |
| Market fit | [The problem](#the-problem), and what we [do not know yet](#risks-and-limits) |
| Code quality | [`contracts/snipbond`](contracts/snipbond/src/lib.rs), [tests](#tests), CI, and [`AGENTS.md`](AGENTS.md) |

## How it works

### To a Stellar address: one approval, one transaction

```mermaid
flowchart LR
  A[Your bonds] -->|one operation per bond| B[Offers on the Stellar exchange]
  B -->|exactly the amount you typed| C[Their wallet, in USDC]
```

Stellar has an operation that sells one asset and delivers another: [Path Payment Strict Receive](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations). You fix what arrives (`destAmount`) and the most you will give (`sendMax`). Snipbond adds one such operation for each bond and puts them all in one transaction. If one bond goes past its limit, everything is cancelled and the app names the bond that caused it.

### To another network: two approvals, two transactions

```mermaid
flowchart LR
  A[Your bonds] -->|approval 1: sell| B[USDC in your own wallet]
  B -->|approval 2| C[Snipbond contract]
  C -->|burn through Circle CCTP| D[Circle forwards it]
  D --> E[Their wallet on Solana, Base,<br/>Arbitrum, Ethereum, Polygon or Avalanche]
```

The bond sale is a classic Stellar operation and the transfer is a contract call, and Stellar does not allow both in one transaction. That is why there are two approvals. Between them the dollars are in your wallet, never in ours.

### The contract

[`contracts/snipbond/src/lib.rs`](contracts/snipbond/src/lib.rs) has one job. `send` takes an exact amount of USDC from the payer, has Circle's TokenMessengerMinter burn it with a forwarding request, and fails if its own balance changed. It refuses unknown networks, zero amounts, and amounts Circle cannot represent. There is no owner, no upgrade and no way to withdraw, because it never holds anything. Without it, this step would take two approvals of its own.

### The rest

- **Prices** come from the live offers on Stellar, not from a price service, so what you see is what you can sell for.
- **No database.** Contacts, settings and a test account's key stay in your browser. History and receipts are read from Stellar and Circle.
- **Test bonds** come from a small server endpoint. It counts requests through a coded memo on its own Stellar transactions, so the limit holds across servers without storing anyone's address.

## What is real and what is a test copy

| Thing | Status |
|---|---|
| USTRY, CETES, TESOURO | Official test tokens from Etherfuse, the issuer. They have no value. |
| GILTS | Official test token. It exists on testnet only: we found no market for it against USDC on mainnet. |
| USDY | **A practice copy we made.** We found no official test token for it. It is also not a government bond: the real one is a dollar token backed by US Treasuries and bank deposits. |
| USDC | Circle's own test USDC |
| Prices | We set the offers ourselves, using real prices copied on the dates in [`prices.json`](src/config/prices.json). [Status](https://snipbond.vercel.app/status) shows them. |
| Interest | Test tokens earn none. The home chart shows real market prices for the bonds you hold. |
| Stock | USTRY and CETES test tokens are scarce, so a new account gets only a few cents of each. |

## Risks and limits

- **Bonds can lose value.** Mexican, Brazilian and UK bonds also follow their currency. In 119 days we measured, CETES fell 13.4% and TESOURO 5.2% against the dollar.
- **A thin market means a worse price.** The limit stops a bad sale, but then you cannot pay from that bond until buyers return.
- **The contract has not been audited.** Mainnet is not in the code at all.
- **Other networks depend on Circle.** If Circle is late, the app says so and keeps tracking the transfer.
- **Not yet tried with the real Varial and xBull extensions.** Connecting, approving, refusing and being on the wrong network were tested with a stand-in that answers the way Varial does.
- **We have no users yet.** Demand is an assumption, and the first step below tests it.

## Tests

| Command | What it proves | Result, 24 December 2026 |
|---|---|---|
| `npm test` | Price direction, rounding, price limit, minimum, splits of one to five bonds that always add up | 38 of 38 pass |
| `cargo test` | No approval, unknown network, zero amount and wrong fee are refused. The contract's balance never changes. | 11 of 11 pass |
| `npm run test:testnet` | Real transactions: exact $5 from five bonds, and one bad part cancels all | 3 of 3 pass |
| `npm run test:e2e` | Every screen and error message in a real browser: 5 bonds, 6 networks, contacts, CSV, a payment cut off halfway | 32 of 32 pass, on the live site |

`npm test` needs no network and no secrets, and CI runs it with the build and the contract tests on every push. The testnet and browser tests need internet, so they have their own commands. For the browser tests, run `npx playwright install chromium` once and keep `npm run dev` open.

We also opened 20 new accounts in a row and paid $5 from each. All 20 worked and the market kept its stock.

## Business model and roadmap

The sender pays 0.25% of a payment, at most $2, shown before they approve. On testnet it is zero. That only adds up with volume: $100,000 of payments a month would bring in at most $250. So the second stage matters more: wallets and payroll apps adding a "Pay from savings" button and sharing the fee.

1. **Test with 10 people** from the Stellar community. Go on if at least 7 finish a payment without help.
2. **Before mainnet:** a contract audit, legal review, and checks for the countries each issuer excludes.
3. **First real users:** people who already hold these bonds on Stellar.
4. **Partners:** a ready-made component for wallets and payroll apps.

These are plans, not results.

## License

[MIT](LICENSE). Snipbond uses [Stellar SDK](https://github.com/stellar/js-stellar-sdk) and [Soroban SDK](https://github.com/stellar/rs-soroban-sdk) (Apache 2.0), [Stellar Wallets Kit](https://github.com/Creit-Tech/Stellar-Wallets-Kit) (MIT), [Next.js](https://nextjs.org) and React (MIT), and noble cryptography (MIT). The Fraunces and Geist fonts are under the SIL Open Font License, included in [`public/fonts`](public/fonts). The pictures were made for Snipbond in Blender.

Not financial advice. Not affiliated with any government, Etherfuse, Ondo or Circle.
