# Snipbond Stellar

**Putting real-world assets to work: spend your bond savings like cash, while the rest keeps earning.**

Snipbond is a payment app on Stellar for people who keep their savings in tokenized government bonds. When you pay someone, it sells just enough of your bonds to cover that payment and sends exactly that amount in USDC, on Stellar or to six other networks through Circle. Unlike a wallet with a swap button, it takes one approval on Stellar instead of a swap and a send, sells the bonds that earn the least first so your best ones keep working, and refuses any price worse than the limit you set. On Stellar the money arrives in under 10 seconds, with no loan and no selling everything first. The rest of your bonds stay in your wallet and keep earning, so you need far fewer idle dollars on the side.

**Live app:** [snipbond.vercel.app](https://snipbond.vercel.app/app) · **Video:** [2 minutes](https://youtu.be/19j_vXE9lQY) · **Contract:** [on testnet](https://stellar.expert/explorer/testnet/contract/CBIOAGIEUTKM5I6UTRNF4G7FQPCMB3GX6IOHZUFKERCG3QPAIFEL3FAC) · **Proof:** [test payments](#proof-on-testnet) · [**For judges**](#for-judges)

[![CI](https://github.com/SannyDermawan/Snipbond/actions/workflows/ci.yml/badge.svg)](https://github.com/SannyDermawan/Snipbond/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE) ![Network: Stellar testnet](https://img.shields.io/badge/network-Stellar%20testnet-1a45b8)

[![Scissors cut a $5 strip from a US savings bond, next to a phone waiting for the payment](docs/images/hero.webp)](https://snipbond.vercel.app)

Built for Stellar Hacks: Full Orbit. It runs on Stellar testnet with test tokens that have no value and earn no interest.

## At a glance

| | |
|---|---|
| **What it is** | An app that pays people straight from your bonds. [See how $5 works](#spend-5-the-other-115-keeps-earning) |
| **Who it is for** | People who own tokenized bonds and also pay with digital dollars day to day. [Who they are](#who-it-is-for) |
| **What is new** | One payment split across several bonds, the ones that earn least sold first, and one approval from bonds to a person on another network. [Compared with a plain path payment](#what-snipbond-adds-to-a-path-payment) |
| **See it work** | [Watch the 2-minute video](https://youtu.be/19j_vXE9lQY), or [open the app](https://snipbond.vercel.app/app), press **Create a test account** and pay. [One minute, no wallet](#try-it-in-one-minute) |
| **Proof** | Payments on Stellar and six other networks, each with [a public record](#proof-on-testnet), and [205 tests](#tests) |
| **Run it yourself** | `npm install`, `npm run dev`. [No key, no `.env`](#how-to-run) |
| **What is mocked** | USDY is our own test copy, and we set the prices of the offers that buy your bonds. [Real or practice](#real-or-practice) |
| **Not done yet** | It runs on testnet only, the contract is not audited, and we have no users yet. [Every limit](#not-done-yet-risks-and-limits) |

## Spend $5. The other $115 keeps earning.

Today you have to choose. Bonds earn, but the people you pay want dollars. Digital dollars pay anyone, but by default they earn nothing.

**With Snipbond you stop choosing.** Say you have $120 in government bonds and buy $5 of food:

1. **You type $5** and approve once.
2. **Snipbond snips off just $5 of bonds** and turns it into dollars.
3. **The food seller has exactly 5.00 USDC** in their wallet in under 10 seconds.
4. **Your other $115 in bonds never moved.** It is still in your wallet, still earning.

No loan. No selling everything first. No money sitting idle "just in case".

**Your best bonds keep working.** Snipbond spends the savings that earn least first, so the rest earns more. If you hold bonds that earn 3.8% and 11.8% a year, your $5 comes from the 3.8% ones. You choose nothing. The order follows [the yearly rates the issuers state](src/lib/rates.ts), before currency moves, so a bond with a higher rate can still lose value in dollars.

**One approval instead of four.** Paying $5 from three bonds with a wallet and a swap takes three sales and a payment, and you work out every amount yourself. With Snipbond you type $5 and approve once. [Compare them side by side](#more-than-a-wallet-with-a-swap-button).

**The price cannot run away from you.** You sell to live offers on Stellar's own exchange. If a price moves more than 0.5% before the sale, everything is cancelled and you keep your bonds. You can set that limit from 0.1% to 5%.

The rest is there to make it effortless:

- **Pay almost anywhere.** Stellar, Solana, Base, Arbitrum, Ethereum, Polygon and Avalanche. The other person does not need Snipbond. It usually takes under 20 seconds to Base, Arbitrum, Ethereum and Polygon, and under 25 seconds to Avalanche and Solana.
- **Who, how much, done.** The pay screen has no bond names, rates or settings on it.
- **People, not addresses.** Save someone once, for every network they use.
- **Receipts anyone can open.** One link, no wallet and no account needed.
- **Feels like an app.** Made for phones first, with its own layout for tablets and computers, light or dark.

[See every feature and why it exists](#what-makes-it-easy-to-use), or [try it in one minute](#try-it-in-one-minute).

## For judges

Each criterion, and where you can check it yourself.

**Built during the hackathon.** All of Snipbond's code was written after the hackathon opened on 14 December 2026. [The commit history](https://github.com/SannyDermawan/Snipbond/commits/main) starts on 24 December.

| Criterion | What to check | Where |
|---|---|---|
| **Working product** (30) | Pay $5 yourself in one minute, with no wallet and no sign-up | [Live app](https://snipbond.vercel.app/app), [the steps](#try-it-in-one-minute), [the video](https://youtu.be/19j_vXE9lQY), [payments on the public record](#proof-on-testnet), [test market stock](https://snipbond.vercel.app/status) |
| **Innovation** (25) | The bonds that earn least go first, one payment is split across several bonds, and one contract call sells bonds and pays someone on another network | [Compared with a plain path payment](#what-snipbond-adds-to-a-path-payment), [the contract](contracts/snipbond/src/lib.rs) |
| **Market fit** (25) | Who it is for, how many hold these bonds on Stellar today, and what it would cost with real money | [Who it is for](#who-it-is-for), [the problem](#the-problem), [real market prices](#what-it-would-cost-on-the-real-market), [what we do not know yet](#not-done-yet-risks-and-limits) |
| **Code quality** (20) | 205 tests, and a fresh clone that runs with no settings | [Tests](#tests), [CI](https://github.com/SannyDermawan/Snipbond/actions/workflows/ci.yml), [contract tests](contracts/snipbond/src/test.rs), [`AGENTS.md`](AGENTS.md) |

## Proof on testnet

Contract: [`CBIOAGIEUTKM5I6UTRNF4G7FQPCMB3GX6IOHZUFKERCG3QPAIFEL3FAC`](https://stellar.expert/explorer/testnet/contract/CBIOAGIEUTKM5I6UTRNF4G7FQPCMB3GX6IOHZUFKERCG3QPAIFEL3FAC)

**Four to open first**

| What it shows | Stellar record |
|---|---|
| Five bonds pay $5 in one transaction | [`b9f8ad83`](https://stellar.expert/explorer/testnet/tx/b9f8ad83d9c9466039cd379d4693abb8cd95c00c11852b0af799882fe009caf7) |
| US bonds become dollars on Solana, with one approval | [`cb794600`](https://stellar.expert/explorer/testnet/tx/cb79460025d312a9b3cdc058f319decca24ddaebcbcffed08832b254b4074a27) |
| Brazilian bonds become dollars on Arbitrum, with one approval | [`53d5d38d`](https://stellar.expert/explorer/testnet/tx/53d5d38d16b67385cee3075f21557114fad9df1245c8a149e615e4ce9405fa59) |
| **Refused:** a bond went past its price limit, so nothing was sold. Our [browser test](tests/e2e/4-errors.spec.ts) showed the app an old price, and Stellar turned the payment down | [`5ddda69c`](https://stellar.expert/explorer/testnet/tx/5ddda69cc3d73b8eaf1cd0d477c5e7a2070bdd208f99b871d7b4ddb92db315a9) |

**And with real prices?** Press **Check mainnet price** on the last screen before you pay. It asks Stellar's real network what your payment would cost there, and sends nothing. [What we measured](#what-it-would-cost-on-the-real-market).

<details>
<summary><b>The payments you see in the video, 28 December 2026</b></summary>

[The video](https://youtu.be/19j_vXE9lQY) films the live app. Parts where you would only wait are marked **Sped up**. The $5 payment on Stellar runs at its real speed.

| In the video | Received | Stellar record | Arrival |
|---|---|---|---|
| $5 to a friend on Stellar, from US bonds | 5.00 USDC | [`185113ff`](https://stellar.expert/explorer/testnet/tx/185113ff13b7bce9e366bf60dd5eb4ad56ba0f4c49064a4bae1251cba6adca26) | Same transaction |
| $5 to a friend on Base, from Brazilian bonds, one approval | 5.00 USDC | [`51537b84`](https://stellar.expert/explorer/testnet/tx/51537b84d6828fbc25995a3e5a3164ecba4cc0262ef31f6bed6fdadf62c52654) | [`0xdb8e4a`](https://sepolia.basescan.org/tx/0xdb8e4a8851f90fd09ccd2dc9ac4353d6bdcb6de52fb37ce26ce4928d88c949fe) |
| A payment past its price limit | Nothing. It was refused | [`5ddda69c`](https://stellar.expert/explorer/testnet/tx/5ddda69cc3d73b8eaf1cd0d477c5e7a2070bdd208f99b871d7b4ddb92db315a9) | None |

</details>

<details>
<summary><b>Every kind of bond, and one approval to three networks</b></summary>

These payments were made with the deployed app between 24 and 27 December 2026. Each amount is what arrived.

**On Stellar, one transaction each**

| Paid from | Received | Stellar record |
|---|---|---|
| US Treasury bond (USTRY) | 0.10 USDC | [`86e97191`](https://stellar.expert/explorer/testnet/tx/86e9719183c118a32383cd04c747158d47e223cbfc82f1194a6d56261362f7d4) |
| Mexican government bond (CETES) | 0.02 USDC | [`d6bd2ad2`](https://stellar.expert/explorer/testnet/tx/d6bd2ad28855a56757281dd2070410989e8d8a6f449f4e23ee9741e41b996755) |
| Brazilian government bond (TESOURO) | 1.00 USDC | [`54c35d5c`](https://stellar.expert/explorer/testnet/tx/54c35d5cf5b0e1a22424b54d9566e77c596fc25ff6dea16976210479bd68044e) |
| UK government bond (GILTS) | 1.00 USDC | [`d402751e`](https://stellar.expert/explorer/testnet/tx/d402751ebf8e5521a86d2309eabf7ffeed2e5a14b458a701a7b2f32e00d1b258) |
| Ondo dollar token (USDY, practice copy) | 1.00 USDC | [`67db127f`](https://stellar.expert/explorer/testnet/tx/67db127f04dd6fac93b3245f41b2d636105be50328a11a3852fa71d56fe4a438) |
| Two bonds, to an address that starts with M | 1.00 USDC | [`2bfadd61`](https://stellar.expert/explorer/testnet/tx/2bfadd61494eef532d99273ec09f5e6721205c83472130c06bf802b9915b71e0) |
| All five, split evenly | 5.00 USDC | [`b9f8ad83`](https://stellar.expert/explorer/testnet/tx/b9f8ad83d9c9466039cd379d4693abb8cd95c00c11852b0af799882fe009caf7) |

**On other networks, sold and sent with one approval**

| Arrived on | Paid from | Received | Sale and transfer | Arrival |
|---|---|---|---|---|
| Solana | US Treasury bond (USTRY) | 1.00 USDC | [`cb794600`](https://stellar.expert/explorer/testnet/tx/cb79460025d312a9b3cdc058f319decca24ddaebcbcffed08832b254b4074a27) | [`4J2CPk5b`](https://explorer.solana.com/tx/4J2CPk5bS5HeW3CCW6TeCkRZiFjtbrdgG6qjL1JxtJ9RRetKjSdodzrzvNay3j78EZ3jV8cyeqbJSZeh28wFsgkU?cluster=devnet) |
| Base | US Treasury bond (USTRY) | 1.00 USDC | [`a419cb9f`](https://stellar.expert/explorer/testnet/tx/a419cb9f53b08da1a274f77ff312f6ff8664ad1f24d8b9bd53fa1cad5c5978e9) | [`0xda5b61`](https://sepolia.basescan.org/tx/0xda5b6164256d009d45059170c5905001bc9bbf5e3a07da46b78b057f40ffd5de) |
| Arbitrum | Brazilian government bond (TESOURO) | 1.00 USDC | [`53d5d38d`](https://stellar.expert/explorer/testnet/tx/53d5d38d16b67385cee3075f21557114fad9df1245c8a149e615e4ce9405fa59) | [`0x619b6c`](https://sepolia.arbiscan.io/tx/0x619b6cdd72b81864a8b1968bd7f0055fad0fd5b0ab34f9957fb246f27a569a86) |

</details>

<details>
<summary><b>All six other networks with two approvals: the sale, the transfer and the arrival</b></summary>

These went through [the earlier version of the contract](https://stellar.expert/explorer/testnet/contract/CDVUJU335HMT2UHFTUMOBSUTTOOUW7SQA6VKDSO6AYEP3CI4MEVVIRVI), which had `send` only.

| Arrived on | Paid from | Received | Sale | Transfer | Arrival |
|---|---|---|---|---|---|
| Solana | Five bonds, split evenly | 1.00 USDC | [`f8450d77`](https://stellar.expert/explorer/testnet/tx/f8450d774c5f51e6f95697e8ac0dbc9c76ec7134ed168c2e95503b542fef1c74) | [`7c5d904e`](https://stellar.expert/explorer/testnet/tx/7c5d904eeee9618bd326702be611098bbae168aaaa757903d47ba54171b4e25b) | [`44Bn9Lvv`](https://explorer.solana.com/tx/44Bn9LvvLsp98zqWkDyYvtrg3iVJH1A39DSwnpfseexrCxw8B9TLpg4aWAm6bqwpqySWGuBMjBMXmS1H5L6mfkQv?cluster=devnet) |
| Base | Three bonds, split evenly | 1.00 USDC | [`24fe9993`](https://stellar.expert/explorer/testnet/tx/24fe9993274deba637c1c00a22b4510568f8665d34d5808ebb15fbe250dc1b1e) | [`97614c6d`](https://stellar.expert/explorer/testnet/tx/97614c6d93ebeae43b5ca91820741d34440e205a2a14d420cc5d2ca560e409df) | [`0xb13fab`](https://sepolia.basescan.org/tx/0xb13fab19a6717ed0906161536fe8318227759776327e33f35b54cb77cd3f487b) |
| Arbitrum | Three bonds, split evenly | 1.00 USDC | [`b5c41875`](https://stellar.expert/explorer/testnet/tx/b5c41875f37bdc75f9064efa457c2b77afc2c5a02a2b27652eee71cb10d822aa) | [`c801126b`](https://stellar.expert/explorer/testnet/tx/c801126b6c7cedc0997125bbd1b569cc8ba62c5ff55a9d5df622cee84627766f) | [`0xcf8c2e`](https://sepolia.arbiscan.io/tx/0xcf8c2e283f969f5ec263b7e4dac978b15074bc90c860c66bf542ddba79985214) |
| Ethereum | Three bonds, split evenly | 1.00 USDC | [`632c07b4`](https://stellar.expert/explorer/testnet/tx/632c07b4f68418016eb53e1ece07a0f5a0d95b60555696d2c2e68ef55b4ff8f3) | [`e10b95ae`](https://stellar.expert/explorer/testnet/tx/e10b95ae6cff5ff97ddff7988e8e0daa12d2887bc931de2b8fdad782fcacabbc) | [`0x3679c0`](https://sepolia.etherscan.io/tx/0x3679c0898289f55f590f2b807e0c78afdb44f1e47ed93c3d943ea9e36efcad21) |
| Polygon | Three bonds, split evenly | 1.00 USDC | [`56281ac1`](https://stellar.expert/explorer/testnet/tx/56281ac10d589c02d8790b208878257ce1f0faecdce3c017b419394e7e18007b) | [`a4c154ab`](https://stellar.expert/explorer/testnet/tx/a4c154ab4b1c9126230ee79bb93fe312bb889a98a33114d04ba8024cebb08126) | [`0x2ea994`](https://amoy.polygonscan.com/tx/0x2ea994e74006cc8024a49a5f5e7a65e754ffc1c39da7c9f6663514e4a4af54eb) |
| Avalanche | Three bonds, split evenly | 1.00 USDC | [`15d184d9`](https://stellar.expert/explorer/testnet/tx/15d184d95b80bdbdcfde2c7b9f70572dc074da9cb1796c0fcca145366f06d698) | [`474ac3ea`](https://stellar.expert/explorer/testnet/tx/474ac3ea8bd3e97b7b589afb09359c2668d905c37bfeb371e6ffef3329690dd2) | [`0x251e04`](https://testnet.snowtrace.io/tx/0x251e0455f9573850d6561178feb6b64283c9e8d088b2222a2359ead05de41ad2) |

</details>

<details>
<summary><b>Paid by hand from the real Varial and xBull wallets, 28 December 2026</b></summary>

The builder's own test, with a new wallet in each.

| Wallet | Paid from | Arrived on | Received | Approvals | Stellar record | Arrival |
|---|---|---|---|---|---|---|
| Varial | US bonds (USTRY) | Base | 1.00 USDC | 1 | [`f90c3b64`](https://stellar.expert/explorer/testnet/tx/f90c3b643fae4b9a00de6f73d29a2b2a00d99ff50da84cbef8cd3239d9fc2b97) | [`0x3b34ee`](https://sepolia.basescan.org/tx/0x3b34ee3e9c545b0e6d296e09f33aa2f82023edfb121530cf9912df6c2ec09859) |
| Varial | Brazilian bonds (TESOURO) | Arbitrum | 1.00 USDC | 1 | [`03cf645a`](https://stellar.expert/explorer/testnet/tx/03cf645aa38345e02105317abe4231be57256a566f2aca076ee14416b6c9dfee) | [`0xb01df8`](https://sepolia.arbiscan.io/tx/0xb01df87328af30f1a53004519ccae0a7900d3e42088f3c44403ff701a29f89c6) |
| Varial | All five | Stellar | 31.76 USDC | 1 | [`56d05123`](https://stellar.expert/explorer/testnet/tx/56d05123bb103a2413cda25a579af535312ff2bfa937a01af4afd734cb712906) | Same transaction |
| xBull | US bonds (USTRY) | Stellar | 5.00 USDC | 1 | [`ea0ae445`](https://stellar.expert/explorer/testnet/tx/ea0ae445d0997c1429e4f510ae0beb996ce8c1a15a82370fb97d37fc22009178) | Same transaction |
| xBull | Brazilian bonds (TESOURO) | Base | 1.00 USDC | 1 | [`bc789386`](https://stellar.expert/explorer/testnet/tx/bc789386e774e10694f8db2661d13a6f40438117bfa02255ed34f0c28aa8b4a6) | [`0x0243e6`](https://sepolia.basescan.org/tx/0x0243e689c7b390aab0fde513c50b990e2ce4575ea0189dc09cdc9033530628d5) |
| xBull | Four kinds at once | Polygon | 15.00 USDC | 2 | [`f779a82e`](https://stellar.expert/explorer/testnet/tx/f779a82e446492d6f7703beb58c4e8df214131f2809a8fbbd030e26f8b134668), [`4b49634e`](https://stellar.expert/explorer/testnet/tx/4b49634eb2078199096b22db82b3a9080c5cd659c5b9c22311b6ef5ce7c29b08) | [`0x5beff0`](https://amoy.polygonscan.com/tx/0x5beff0a4a1e38be9ce1974f9d227840849c102048c1375c166ff138439066d36) |
| xBull | Three kinds at once | Base | 15.37 USDC | 2 | [`bf3ed2c0`](https://stellar.expert/explorer/testnet/tx/bf3ed2c02d4118bc224f143d7efe70d6ebce79fe746b862b0d8385d55e509214), [`30dfca10`](https://stellar.expert/explorer/testnet/tx/30dfca1076826158c868e7929a786775f6156f79fe00f97eeb04d538cd192daa) | [`0x2ed516`](https://sepolia.basescan.org/tx/0x2ed516ee0e815106379d0d8436276e542b846461e09451af7d572c303162c23b) |

</details>

<details>
<summary><b>To wallets that could not receive USDC</b></summary>

| The wallet | What arrived | Stellar record |
|---|---|---|
| Never opened before | 8.6816104 XLM, about $1.00. The payment also opened the wallet. | [`800cf463`](https://stellar.expert/explorer/testnet/tx/800cf4635776f44235f26fed3225cd7f0efe7edbb8ce340631fdb768c322e604) |
| Open, but USDC not turned on | 8.6816106 XLM, about $1.00 | [`51a17656`](https://stellar.expert/explorer/testnet/tx/51a1765627997d7173c3f766a54635c0c3f1674e98074ef9d122ec2505c39cd2) |
| Never opened, and the sender insisted on USDC | 1.00 USDC, after its owner approved once | [kept](https://stellar.expert/explorer/testnet/tx/5e52174771a83d11eb2d78df17e8a1c6ddf5f7cd8168c4608aa75df443be5f7e), [collected](https://stellar.expert/explorer/testnet/tx/477c2f7567eff055899df97c37dd09e9ec42f71581675ee611e2836e278b9786) |

</details>

## Real or practice

No real money is used anywhere.

| | What |
|---|---|
| **Real, on testnet** | Etherfuse's official test bonds (USTRY, CETES, TESOURO, GILTS), Circle's own test USDC and CCTP, Soroswap's own pools, Stellar's own exchange, and our contract |
| **Our practice part** | USDY, a copy we made because we found no official test token, and the offers that buy your bonds. We set those prices ourselves, copied from real ones |
| **Only reads mainnet** | **Check mainnet price** and the price chart. They read real offers and trades, and can sign nothing |

<details>
<summary><b>More about each one</b></summary>

| Thing | Status |
|---|---|
| USTRY, CETES, TESOURO | Official test tokens from Etherfuse, the issuer. They have no value. |
| GILTS | Official test token. The real token is already on mainnet, but it has no market there yet, so the app labels it **No mainnet market yet**. |
| USDY | **A practice copy we made.** We found no official test token for it. It is also not a government bond: the real one is a dollar token backed by US Treasuries and bank deposits. |
| USDC | Circle's own test USDC |
| Soroswap's pools | Soroswap's own testnet pools, with official USTRY, CETES and TESOURO. Little is traded there, so their prices drift from the real ones. We traded in them to bring them closer, and a pool that asks for more bonds than the exchange is not used. A few times a day [a keeper](src/server/keeper.ts) brings a price back when it is far off, and buys more of a bond when fewer than 10 new accounts could still start, if somebody sells it. It trades test tokens only, at most $1,000 a day for each bond, and stops while enough is left for new accounts. |
| Prices | We set the offers ourselves, using real prices copied on the dates in [`prices.json`](src/config/prices.json). [Status](https://snipbond.vercel.app/status) shows them. |
| Interest | Test tokens earn none. The rates under See details are what Etherfuse and Ondo state for the real bonds, copied by hand on 26 December 2026, each in its own currency. A higher rate can still lose to a falling currency. The chart shows real market prices from Stellar mainnet, once a day. A single trade far from that week's price is left out. GILTS has no market there, so it has no chart. |
| Stock | Official test tokens are scarce. A new test account starts with $36: $10 each of CETES, TESOURO and USDY, $5 of USTRY and $1 of GILTS, the two we have least of. A wallet gets the same once, the first time it connects, after one approval. Once a day each account can add more: a mix of $30, or one bond up to the amount above. Bonds you pay with go back into stock, and our own tests give theirs back when they end. If one kind runs out, a new account still gets the other four. |

</details>

## From the '26 Mixtape

Snipbond connects three tracks from the mixtape: tokenized bonds, Circle CCTP and the Varial wallet.

| What 2026 shipped | How Snipbond uses it | Proof |
|---|---|---|
| Tokenized bonds and funds | Pay with tokenized government bonds from Etherfuse: USTRY (US), CETES (Mexico), TESOURO (Brazil) and GILTS (UK). USDY in the demo is a test copy, not Ondo's official token. | Payment transactions: [US](https://stellar.expert/explorer/testnet/tx/86e9719183c118a32383cd04c747158d47e223cbfc82f1194a6d56261362f7d4), [Mexico](https://stellar.expert/explorer/testnet/tx/d6bd2ad28855a56757281dd2070410989e8d8a6f449f4e23ee9741e41b996755), [Brazil](https://stellar.expert/explorer/testnet/tx/54c35d5cf5b0e1a22424b54d9566e77c596fc25ff6dea16976210479bd68044e), [UK](https://stellar.expert/explorer/testnet/tx/d402751ebf8e5521a86d2309eabf7ffeed2e5a14b458a701a7b2f32e00d1b258), [all five at once](https://stellar.expert/explorer/testnet/tx/b9f8ad83d9c9466039cd379d4693abb8cd95c00c11852b0af799882fe009caf7) |
| Circle CCTP | Sends USDC to 6 other networks. Paying from US, Mexico or Brazil bonds takes one approval. Other bonds, or a pool price worse than Stellar's own exchange, take two. | Cross-network transactions: [US bonds to Solana](https://stellar.expert/explorer/testnet/tx/cb79460025d312a9b3cdc058f319decca24ddaebcbcffed08832b254b4074a27), [Brazil bonds to Arbitrum](https://stellar.expert/explorer/testnet/tx/53d5d38d16b67385cee3075f21557114fad9df1245c8a149e615e4ce9405fa59), [all six networks](#proof-on-testnet). [Contract tests](contracts/snipbond/src/test.rs) |
| Varial wallet | You make the payment in Snipbond, using the Varial or xBull wallet you already have. Snipbond prepares the payment, then your wallet pops up so you can confirm it. No new wallet needed. | [Varial test](tests/e2e/10-varial.spec.ts), [its payment](https://stellar.expert/explorer/testnet/tx/10ec53ed3eb67b75c41add10548e373bd63ba39270b3a4f1b1bdac050d3ee57e), [xBull test](tests/e2e/12-xbull.spec.ts). Paid by hand from both: [Varial](https://stellar.expert/explorer/testnet/tx/f90c3b643fae4b9a00de6f73d29a2b2a00d99ff50da84cbef8cd3239d9fc2b97), [xBull](https://stellar.expert/explorer/testnet/tx/bc789386e774e10694f8db2661d13a6f40438117bfa02255ed34f0c28aa8b4a6) |

## Who it is for

**Made for people who own bonds and still pay for things every day.** People already [use digital dollars as everyday money](https://www.theblock.co/news/markets/2026-02-17-cryptos-300-billion-stablecoin-supply-is-increasingly-used-as-everyday-money-global-study-finds-390057), and some also own tokenized bonds. Today they have to keep a pile of dollars aside for spending, and that pile earns nothing. With Snipbond the pile can go into bonds too. They hold bonds, and pay as usual.

> **An example, not a real user.** Bia lives in São Paulo. Each month she puts $200 into tokenized bonds and keeps $600 in digital dollars for the month's spending: rent to her flatmate, dinners with friends, money to her mother. The $200 earns, the $600 waits and earns nothing. With Snipbond the $600 can sit in bonds too, so all $800 earns while it waits, and she still pays every week.

Digital dollars are already big in Brazil, where officials report that [over 90% of crypto flows involve stablecoins](https://www.chainalysis.com/blog/latin-america-crypto-adoption-2025/). Bia is made up, but people in her position are already on Stellar. On 27 December 2026, its public ledger showed 766 accounts holding at least $1 of the five tokens Snipbond supports: four government bonds and Ondo's dollar token. 237 of them also keep at least $1 of USDC beside those, which by default earns nothing. The group is still small. We think one reason is that, until now, paying from a bond took several steps by hand. With Snipbond, their bonds can pay. So they can keep far fewer dollars idle, and put the rest into bonds too. More of their money earns, and they still spend as usual.

**Why it could grow the market.** [About $277 billion](https://defillama.com/stablecoins) sits in stablecoins today and by default earns nothing in the holder's wallet. Tokenized government bonds hold about $16.4 billion, [US Treasury funds](https://app.rwa.xyz/treasuries) plus about $0.8 billion [from other countries](https://app.rwa.xyz/government-bonds), roughly one seventeenth of that. About $1.8 billion of the US funds is already on Stellar. A little over $0.5 billion of that is in tokens Snipbond supports. (Figures from 30 December 2026.) Stellar could always turn a bond into a payment, but only by hand: pick a bond, work out how much to sell, watch the price. We think that is one reason people keep idle dollars "just in case". Snipbond makes that one approval, so bonds can do the job of those spare dollars while they keep earning. We can't say yet how much money would move; that's what we want to test with real users.

## What Snipbond adds to a path payment

Stellar can already sell one asset and deliver another in a single operation, the path payment. Snipbond uses it, and adds what is missing between that operation and a person with savings:

| | A path payment alone | What Snipbond adds |
|---|---|---|
| **Which bond is sold** | You name one asset yourself | It picks for you: [the bonds that earn least go first](src/lib/pay.ts), so the best ones keep earning |
| **More than one bond** | One operation sells one asset | One payment is split across up to five bonds, in one transaction and one approval. All of it happens or none of it |
| **How much is sold** | You work out a limit for each asset | Every bond gets its own limit, 0.5% above the price you saw |
| **Someone on another network** | It cannot leave Stellar | [One contract call](contracts/snipbond/src/lib.rs) sells US, Mexican and Brazilian bonds and sends the dollars to Solana, Base, Arbitrum, Ethereum, Polygon or Avalanche, with one approval |
| **A wallet that cannot take USDC** | The payment fails | The app sees it first, says why, and offers a way that works |

That contract call, `sell_and_send`, does the sale and the transfer together. It sells each bond for an exact amount of USDC on Soroswap, a Stellar exchange that contracts can use, and has Circle carry that USDC to the other network. If a price passes its limit or Circle refuses, the bonds never leave the wallet.

## Try it in one minute

1. Open [snipbond.vercel.app/app](https://snipbond.vercel.app/app) and press **Create a test account**. It takes about 5 seconds and starts with five kinds of free test bonds, $36 in all.
2. Press **Pay someone**. Nobody to pay? Press **Use our test wallet**, or paste any testnet address. Type `5`.
3. The bar shows the piece your payment cuts off, and what you still have. Curious which bonds pay? Press **See details**. There you can also split evenly, leave a bond out, or type your own amounts.
4. Press **Continue**, check it, then press **Pay $5.00**. It takes under 10 seconds on Stellar.
5. Press **View on Stellar** to see the payment on the public record.

Paying someone on another network? Base, Arbitrum, Ethereum and Polygon usually take under 20 seconds, and Avalanche and Solana under 25 seconds.

[![Snipbond on a computer: total savings, five bonds as cards, the latest payments, and a form to pay someone](docs/images/app-home.webp)](https://snipbond.vercel.app/app)

![Snipbond on a phone: the savings, a payment, where the money comes from, the price chart, and the dark look](docs/images/app-phone.webp)

## How to run

**Nothing to install:** the same app runs live at [snipbond.vercel.app/app](https://snipbond.vercel.app/app).

**On your computer:** you need [Node.js 22.12 or newer](https://nodejs.org) and an internet connection. Nothing else: no API key, no `.env` file, no wallet, no faucet, no Rust, no Docker.

```bash
git clone https://github.com/SannyDermawan/Snipbond.git
cd Snipbond
npm install
npm run dev
```

Open http://localhost:3000/app, press **Create a test account**, then pay. The account starts with free test bonds in it.

It takes about a minute, on Linux and Windows. If our public test market is down, over its limit or out of stock, your copy builds its own market on testnet and carries on. The screen shows each step, and every bond is then labelled **Practice copy**.

**Environment variables:** none are needed. These are optional, and [`.env.example`](.env.example) explains the first two.

| Variable | What it does | Without it |
|---|---|---|
| `MARKET_SECRET` | The testnet key that hands out test bonds on our live site. It is not in this repository | Your copy asks our public test market for bonds |
| `SNIPBOND_PUBLIC_MARKET` | Set it to `off` and your copy builds its own test market | Our public test market is used |
| `BASE_URL` | The address the browser tests open | `http://localhost:3000` |

To run the tests, see [Tests](#tests). [`AGENTS.md`](AGENTS.md) has the same steps in short.

<details>
<summary><b>Measured times, from clone to payment</b></summary>

Measured from a fresh clone on GitHub's hosted machines, 24 December 2026, with no settings and no secrets:

| | Linux | Windows |
|---|---|---|
| `npm install` | 15 to 27 seconds | 53 to 54 seconds |
| First page after `npm run dev` | 4 to 6 seconds | 6 to 7 seconds |
| Test account ready | 7 seconds | 9 seconds |
| Test account ready when your copy builds its own market | 22 seconds | 20 seconds |
| Free test bonds added | 4 to 5 seconds | 5 seconds |
| $5 payment | 3 seconds | 3 seconds |

</details>

## What it has done so far

| | |
|---|---|
| Kinds of savings you can pay from | 5: four government bonds and one dollar token |
| Networks a payment has arrived on | 7, each with a [record you can open](#proof-on-testnet) |
| Approvals to pay on Stellar | 1, in one transaction |
| Time for a $5 payment on Stellar | Under 10 seconds |
| New accounts opened in a row, each paying $5 | 20 of 20 worked |
| Fresh clones that run with no settings | 4 of 4, on Linux and Windows |
| Tests | [205, all passing](#tests), 88 of them in a real browser on the live site |

All of this is on testnet.

## The problem

People already [use digital dollars as savings and as pay](https://www.theblock.co/news/markets/2026-02-17-cryptos-300-billion-stablecoin-supply-is-increasingly-used-as-everyday-money-global-study-finds-390057). But dollars sitting in your own wallet earn nothing by default. The Block estimates that holders give up [about $12 billion a year](https://www.theblock.co/newsletters/tokenization-briefing/2026-09-24-stablecoin-holders-are-foregoing-12-billion-a-year-in-yield-heres-why-416286), and a US law passed in 2025 [bars issuers from paying interest](https://www.everycrsreport.com/reports/IF13174.html) to people for holding them, [from 18 January 2027 at the latest](https://www.sullcrom.com/SullivanCromwell/_Assets/PDFs/Memos/GENIUS-Act-Enacted.pdf).

Tokenized government bonds do earn. The catch is spending them. Almost no one accepts a bond as payment, so you pick a bond, work out how much to sell, then sell and send it yourself. Cashing out with an issuer can still mean [waiting for office hours](https://www.ecb.europa.eu/press/financial-stability-publications/macroprudential-bulletin/html/ecb.mpbu202604_04.en.html). Billions in tokenized assets sit on Stellar, yet [most are not actively traded](https://247wallst.com/investing/cryptocurrency/2026/09/25/stellar-now-hosts-2-75-billion-in-tokenized-real-world-assets-what-does-it-mean-for-xlm-holders/). Idle money is not only a crypto habit either: UK savers miss [around £12 billion a year](https://www.hl.co.uk/news/hl-analysis-inactivity-costs-uk-savers-billions-in-missed-interest-each-year) in low-rate bank accounts.

So people keep extra dollars aside "just in case", and that money earns nothing.

**Who feels this:** people who own tokenized bonds and also pay with digital dollars day to day, for shopping, friends or anything else. Snipbond is for them, the ones who pay. Whoever they pay does not need it.

**What Snipbond changes:** it joins the sale and the payment. Type $5, approve, and it sells $5 of your bonds and delivers USDC. The rest stays invested. There is no loan.

## More than a wallet with a swap button

Snipbond is not a wallet, and it does not sell bonds. You connect the wallet you already use, Varial or xBull, and pay with the bonds you already have in it. Snipbond prepares the payment. Your wallet approves it.

You owe a friend $5 and want to pay it from three bonds:

| | A wallet and a swap | Snipbond |
|---|---|---|
| **You work out** | How much of each bond to sell so that $5 is left | Nothing. You type what your friend should get |
| **You approve** | Three swaps, then the payment: 4 times | Once |
| **A price moves halfway** | Some bonds are sold and your friend is still waiting | Everything is cancelled and you keep your bonds |
| **You sold a little too much** | The extra dollars sit there and stop earning | There is no extra. The rest is still bonds |
| **Your friend's wallet cannot take USDC** | The payment fails | You are told why, and offered a way that works |
| **Your friend is on another network** | You also need a bridge, and they may need gas there | One approval from US, Mexican and Brazilian bonds, two from the others. Nothing from them |

A swap changes what you hold. Snipbond gets someone paid.

**Where do the bonds come from?** From the issuer or the Stellar market, as they do today. Snipbond has no buy button. On testnet it hands out free test bonds, and a one-click test account that keeps its key in your browser, only so that anyone can try a payment.

## What makes it easy to use

**Made for bond holders, not crypto experts.** Selling a bond yourself means finding where to sell it, checking the price, working out how much to sell and approving each step. Snipbond does all of that for you. You type how much to pay and approve once. It sells the bonds that earn the least first, checks the price and stops if the price is bad.

You pick who and how much, and that is all. Contacts, receipts, a price chart, exports, light and dark are there when you want them. On a phone it works like an app.

<details>
<summary><b>Every feature, and why it is there</b></summary>

| Feature | Why it is there |
|---|---|
| One-click test account | Most people who try this have no wallet and no test tokens. It starts with a few free test bonds, so they can pay at once. |
| Connect Varial or xBull | Your money stays in your own wallet. Snipbond never holds it. |
| Add free test bonds | You need bonds before you can try a payment. On testnet there is nothing to buy. |
| Pay a Stellar address | The sale and the payment are one transaction, so it can never stop halfway. |
| Pay on 6 more networks | The other person may not use Stellar. They press nothing and need no gas token. |
| Type, paste or scan the address | You can type or paste the wallet address, or scan or upload a QR code of it. The QR only fills in the address (and the memo, for exchanges). The payment is still sent as USDC. |
| Exchange addresses that start with M | Some exchanges give each customer one, so they know whose deposit it is. Paste it like any other address. No memo to copy, and none to forget. |
| Five kinds of savings | People differ in risk and currency: US, Mexican, Brazilian and UK bonds, and a dollar token. |
| Pay in three steps | Who, how much, pay. Someone who has never heard of a bond can do it. A bar shows the piece that goes and the part that stays. |
| The savings that earn least pay first | What you keep is then what earns most. It uses the yearly rates the issuers state, dated in [`rates.ts`](src/lib/rates.ts). |
| Your own way, under See details | Split evenly to keep your mix, leave a bond out, or type the dollars for each one. The app checks that they add up. |
| Paying a wallet that cannot take USDC yet | New wallets, and wallets that never accepted USDC, cannot receive it. The app says which of the two it is and asks if you want to send XLM of the same value instead. |
| Price chart | How your bonds did in a week, a month, three months or a year, in percent and in dollars. All together or one by one, from real market prices. |
| Full breakdown first | You see what is sold, the most that can be sold, the fee and what is left before you approve. |
| 0.5% price limit | Prices move while you read. Past the limit nothing is sold. You can change it from 0.1% to 5%. |
| Works like an app | On a phone the menu and the main button are under your thumb, and amounts are typed on large keys. Tablets and computers get their own layout. It can be put on the home screen. |
| Light and dark | Light at first, dark if you choose it. |
| Optional minimum | Some people want savings that payments cannot touch. It starts at 0, so nothing needs setting up. |
| Contacts for every network, and pay again | Most people pay the same few people, and long addresses are easy to copy wrong. One 0x address can be saved for each network that person uses, under one name. |
| Activity and CSV | You may need records of what you paid, for your books or your taxes. |
| Receipts you can share | Copy a link and send it. It opens without a wallet or an account. Every payment also opens on the explorer of the network it arrived on. |
| Check mainnet price | Test prices are ours. This button on the last screen before you pay asks the real market what the same payment would sell there. No money is sent. |
| Keeps trying on a weak connection | Phones lose requests. The app asks again by itself, and says so only when the network is really away. |
| Continue sending | From UK bonds and Ondo dollars, a payment to another network has two steps. If it stops between them, you see where your money is and finish it. |

</details>

## How it works

### To a Stellar address: one approval, one transaction

```mermaid
flowchart LR
  A[Your bonds] -->|one operation per bond| B[Offers on the Stellar exchange]
  B -->|exactly the amount you typed| C[Their wallet, in USDC]
```

Stellar has an operation that sells one asset and delivers another: [Path Payment Strict Receive](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations). You fix what arrives (`destAmount`) and the most you will give (`sendMax`). Snipbond adds one such operation for each bond and puts them all in one transaction. If one bond goes past its limit, everything is cancelled and the app names the bond that caused it.

### To another network from US, Mexican and Brazilian bonds: one approval

```mermaid
flowchart LR
  A[Your USTRY, CETES<br/>and TESOURO] -->|sell_and_send: one approval| B[Soroswap pools]
  B -->|exactly the USDC needed| C[Snipbond contract]
  C -->|burn through Circle CCTP| D[Circle forwards it]
  D --> E[Their wallet on Solana, Base,<br/>Arbitrum, Ethereum, Polygon or Avalanche]
```

These three bonds have official pools on Soroswap's testnet, so the contract can sell them itself. The sale and the transfer are one Stellar transaction: both happen or neither does. Circle then delivers the dollars on the other network, which is a separate transaction there.

Just before the last screen, the app asks the pools for a price. If they would take more of a bond than Stellar's own exchange, or do not answer, the payment goes the way below. The app says which one before you approve.

<details>
<summary><b>To another network from the other bonds: two approvals, two transactions</b></summary>

```mermaid
flowchart LR
  A[Your bonds] -->|approval 1: sell| B[USDC in your own wallet]
  B -->|approval 2| C[Snipbond contract]
  C -->|burn through Circle CCTP| D[Circle forwards it]
  D --> E[Their wallet on Solana, Base,<br/>Arbitrum, Ethereum, Polygon or Avalanche]
```

Here the bond sale is a classic Stellar operation and the transfer is a contract call, and Stellar does not allow both in one transaction. That is why there are two approvals. Between them the dollars are in your wallet, never in ours.

</details>

<details>
<summary><b>To a wallet that cannot receive USDC yet</b></summary>

On Stellar, a wallet holds only the tokens its owner said yes to. The one exception is XLM, the network's own currency. So before anything is signed, the app looks at the address and tells the sender what it found:

- **The wallet is new.** It is not open yet, and its first deposit has to be at least 1 XLM. The sale, the opening and the XLM payment go in one transaction.
- **The wallet is open but has not turned on USDC.** The sale and the XLM payment go in one transaction.

Either way the other person does nothing and gets the same value. If it has to be USDC, the app can leave it on Stellar in their name (a [claimable balance](https://developers.stellar.org/docs/build/guides/transactions/claimable-balances)) with a link where they collect it with one approval. The sender can take it back until then.

</details>

### The contract

[`contracts/snipbond/src/lib.rs`](contracts/snipbond/src/lib.rs) has two functions that move money. `send` takes an exact amount of USDC from the payer, has Circle's TokenMessengerMinter burn it with a forwarding request, and fails if its own balance changed. It refuses unknown networks, zero amounts, and amounts Circle cannot represent. `sell_and_send` first sells bonds on Soroswap, for an exact amount of USDC and never more than the limit you signed, and then does the same. It takes the most you agreed to sell, sells what the pool really asks, and gives the rest back in the same step, so a trade by somebody else a second earlier does not break your payment. There is no owner, no upgrade and no way to withdraw, because nothing stays in the contract after a payment.

### The rest

- **Prices** come from the live offers on Stellar, not from a price service, so what you see is what you can sell for.
- **Never sent twice.** A transfer to another network is saved before it goes out. If the connection drops, the app first asks the network what happened, and then continues.
- **No database.** Contacts, settings and a test account's key stay in your browser. History and receipts are read from Stellar and Circle.
- **The test market looks after itself.** [A scheduled job](.github/workflows/keeper.yml) is set to ask the site every 3 hours to check the pools and the stock. GitHub skips some of those runs, so in practice it is a few times a day. Its daily limits are counted from the public ledger.
- **Test bonds** come from a small server endpoint. It counts requests through a coded memo on its own Stellar transactions, so the limit holds across servers without storing anyone's address.

## How Stellar is used

Every payment starts on Stellar, and most of Snipbond is Stellar's own features put together.

| Part of Stellar | What Snipbond does with it | Code |
|---|---|---|
| Path Payment Strict Receive | Sells just enough of each bond so that the exact amount arrives | [`src/lib/tx.ts`](src/lib/tx.ts) |
| Several operations in one transaction | Five bonds and one payment either all go through or none do | [`src/lib/tx.ts`](src/lib/tx.ts) |
| The built-in exchange | Its live offers are the prices you see and the ones you get | [`src/lib/quotes.ts`](src/lib/quotes.ts) |
| Soroban smart contract | Sells US, Mexican and Brazilian bonds and hands the USDC to Circle for six other networks, in one call | [`contracts/snipbond`](contracts/snipbond/src/lib.rs) |
| Create Account | Opens a wallet nobody has used yet, in the same transaction that pays it | [`src/lib/tx.ts`](src/lib/tx.ts) |
| Muxed accounts (M addresses) | Deliver to one customer of an exchange without a memo | [`src/lib/strkey.ts`](src/lib/strkey.ts), [`src/lib/pay.ts`](src/lib/pay.ts) |
| Claimable balances | Keep USDC in someone's name until they accept it, and let the sender take it back | [`src/lib/held.ts`](src/lib/held.ts) |
| Trustlines and account data | Tell the sender what the other wallet can receive, and if it needs a memo | [`src/lib/pay.ts`](src/lib/pay.ts) |
| Soroswap's pools | Where the contract sells, because a contract cannot reach Stellar's built-in exchange | [`contracts/snipbond`](contracts/snipbond/src/lib.rs), [`src/lib/tx.ts`](src/lib/tx.ts) |
| The public ledger | History, receipts and the limit on free test bonds, without a database | [`src/lib/history.ts`](src/lib/history.ts), [`src/server/limits.ts`](src/server/limits.ts) |

## How Circle and the bond issuers are used

| From | What it powers | Code |
|---|---|---|
| Circle USDC | What the other person receives | [`src/lib/assets.ts`](src/lib/assets.ts) |
| Circle CCTP, with forwarding | Burns USDC on Stellar and delivers it on the other network, so the receiver needs no gas token | [`src/lib/bridge.ts`](src/lib/bridge.ts) |
| Circle's fee and message API | The fee before you approve, and the arrival afterwards | [`src/lib/circle.ts`](src/lib/circle.ts) |
| Etherfuse test tokens | USTRY, CETES, TESOURO and GILTS, the bonds you pay from | [`src/lib/assets.ts`](src/lib/assets.ts) |
| Real trades and live offers on Stellar mainnet, read only | The price chart, and [what a payment would cost there](#what-it-would-cost-on-the-real-market) | [`src/lib/candles.ts`](src/lib/candles.ts), [`src/lib/realmarket.ts`](src/lib/realmarket.ts) |

## What it would cost on the real market

Our test prices are ours, so here is the same question put to real buyers. On 27 December 2026 at 11:05 UTC we asked Stellar's real network what $5 and $20 would sell, the way a payment asks. We signed and sent nothing.

**See it yourself:** open [the app](https://snipbond.vercel.app/app#pay), type an amount, press **Continue**, and on the last screen before you pay press **Check mainnet price**. It asks about your own payment, and shows the answer apart from the test payment.

| Bond | Sold for $5 | Sold for $20 | Lost to the price on $20 |
|---|---|---|---|
| USTRY | 4.6097 | 18.4387 | 0.03%, under $0.01 |
| CETES | 82.7187 | 330.8749 | 0.03%, under $0.01 |
| TESOURO | 21.7884 | 87.1537 | 0.03%, under $0.01 |
| USDY | 4.3495 | 17.3981 | 0.16%, $0.03 |
| GILTS | No market yet | No market yet | Cannot be checked yet |

"Lost" is the gap to the middle between the best buyer and the best seller. **UK bonds are the exception.** The real GILTS token already exists on mainnet, but almost nobody trades it: on that day, $2 would have cost about 330 GILTS, worth some $470. That is not a real price, so **Check mainnet price** says that there is no market yet and shows no number. You can still pay with GILTS on testnet. [The status page](https://snipbond.vercel.app/status) asks again for all five bonds every time it opens.

## Not done yet, risks and limits

**Not done yet**

- **No payments on mainnet.** The code cannot make one. It only reads prices there.
- **No audit** of the contract.
- **No users yet.** That enough people want this is our assumption. We have not proven it yet.
- **Saying no was not tested in the real wallets.** The real Varial (5.53.1) and xBull (1.40.0) extensions connect, get their bonds and pay in our browser tests. On 28 December 2026 we also paid by hand from both: Varial on Stellar, Base and Arbitrum, xBull on Stellar, Base and Polygon. Refusing was tested with a stand-in that answers the way Varial does. Right after a wallet is opened, Varial can warn that there is not enough XLM for the fee, because it has not seen the new balance yet. The payment still goes through.
- **UK bonds and Ondo dollars** still need two approvals to reach another network, and USDY here is our own test copy.
- **UK test bonds are scarce.** On 28 December 2026 we had enough for fewer than 30 new accounts, and nobody was selling more on testnet. Without them, a new account still gets the other four.

**Risks and limits**

- **Not every wallet can receive USDC.** This is a rule of Stellar and not of Snipbond: ["A trustline must be established for an account to receive any asset except lumens (XLM)."](https://developers.stellar.org/docs/learn/fundamentals/stellar-data-structures/accounts) We cannot switch USDC on for somebody else. What we do instead:
  - A **new** wallet is not active until it holds at least 1 XLM. The app offers to send XLM, which also makes it active. A payment too small for that is stopped, with a button that raises it.
  - An **active** wallet that has not turned on USDC is offered XLM of the same value.
  - Being active is not enough for USDC. The owner still has to turn it on, and then every later payment arrives as USDC. [Here is a payment to a wallet nobody had opened](https://stellar.expert/explorer/testnet/tx/800cf4635776f44235f26fed3225cd7f0efe7edbb8ce340631fdb768c322e604).
- **XLM moves in price.** Someone who gets XLM can have a little more or less later.
- **Some wallets hide test money.** MetaMask, for example, may show only Stellar's real network. The payment is on the public record either way.
- **Bonds can lose value.** Mexican, Brazilian and UK bonds also follow their currency. From 26 August to 23 December 2026, CETES fell 13.3% and TESOURO 5.2% against the dollar.
- **A thin market means a worse price.** The limit stops a bad sale, but then you cannot pay from that bond until buyers return.
- **A pool can run out of room, or drift.** Large payments move the price of a small pool, and on testnet anyone can push it. Past the limit nothing is sold, and before that the app goes back to two approvals for a while. The payment still goes through. [A keeper](src/server/keeper.ts) checks the test pools a few times a day.
- **Other networks depend on Circle.** If Circle is late, the app says so and keeps tracking the transfer.
- **An account is not always one person.** The 766 accounts we counted on the ledger can include exchanges, companies, reward programs and people with several accounts. Most hold little. [How we counted](docs/RESEARCH.md#who-holds-these-assets-on-stellar).

<details>
<summary><b>What could go wrong, and what stops it</b></summary>

| Someone tries to | What stops it |
|---|---|
| Spend from your wallet through our contract | Every call needs your signature, and it covers the bonds, the amounts, the network and the receiver |
| Move a price while you pay | The most that can be sold is in what you sign. Past it, everything is cancelled |
| Take money out of the contract | Nothing stays in it. It checks its own balance on every payment, and has no owner, upgrade or withdraw function |
| Swap in another exchange, dollar or bridge | The USDC, Circle and Soroswap addresses were fixed when the contract was made |
| Make you pay twice after a lost connection | The app asks the network what happened before it sends anything again |
| Use our website to trick you | Your own wallet shows and approves every transaction. A changed website could still ask you to sign something else, so read what your wallet shows |
| Take a test account's key | It is in your browser only and guards test tokens. Never put real money in it |

The contract still trusts Circle and Soroswap to work as published.

</details>

<details>
<summary><b>Who may hold the real bonds</b></summary>

The issuers decide, not Snipbond. This is what they state, read on 27 December 2026. It is not legal advice, and the lists change.

| Bond | Issuer | Not available to |
|---|---|---|
| USTRY, CETES, TESOURO, GILTS | Etherfuse, a Mexican company. It says Swiss law covers the tokens. | Individuals in the United States and [more than 20 other countries](https://etherfuse.com/legal/legal-qa) |
| USDY | Ondo | The United States, US persons and people in [other listed places](https://docs.ondo.finance/ondo-stocks/eligibility). USDY [follows that list](https://docs.ondo.finance/general-access-products/usdy/eligibility). Some countries, Brazil among them, allow only qualified investors. |

On testnet anyone can try Snipbond, because the tokens have no value. Before mainnet, Snipbond has to check these rules for the person who pays.

</details>

## Tests

| Command | What it proves | Result, 28 December 2026 |
|---|---|---|
| `npm test` | Price direction, rounding, price limit, splits that always add up, which bonds pay first, your own amount for each bond, the chart, the keys, reading QR codes, asking again when a request gets lost, the limits of the stock keeper | 86 of 86 pass |
| `cargo test` | No approval, unknown network, zero amount and wrong fee are refused. The contract's balance never changes. A price past its limit, or a refused transfer, gives the bonds back. | 19 of 19 pass |
| `npm run test:testnet` | Real transactions: exact $5 from five bonds, one bad part cancels all, XLM to a new wallet, USDC kept and collected, bonds sold and sent with one approval | 12 of 12 pass |
| `npm run test:e2e` | Every screen and error message in a real browser on phone, tablet and computer sizes, both looks, 5 bonds, 6 networks, a payment cut off halfway, a QR code read from a picture and from the camera, a weak phone connection, and payments with the real Varial and xBull extensions | 88 of 88 pass, on the live site |

`npm test` needs no network and no secrets, and CI runs it with the build and the contract tests on every push. The testnet and browser tests need internet, so they have their own commands. When they end, passed or failed, they give the test bonds they still hold back to the market. For the browser tests, run `npx playwright install chromium` once and keep `npm run dev` open.

On a slow phone (a quarter of the speed, 1.6 Mbit/s), the first screen is drawn in 1.7 seconds and downloads 244 KB. Nothing jumps while it loads.

We also tried the QR codes by hand on 28 December 2026. A laptop camera read a code shown on a phone, a phone camera read one too, and uploading a picture worked on both. On the laptop we uploaded a QR code and finished the payment. An exchange's address code filled in the address but held no memo, so the memo has to be typed or scanned from its own code.

We also opened 20 new accounts in a row and paid $5 from each. All 20 worked and the market kept its stock.

## Business model and roadmap

The plan for mainnet: the sender pays 0.25% of a payment, at most $2, shown before they approve. This fee is not built yet, and on testnet Snipbond takes nothing. That only adds up with volume: $100,000 of payments a month would bring in at most $250. So the second stage matters more: wallets and payroll apps adding a "Pay from savings" button and sharing the fee.

1. **Before mainnet:** a contract audit, legal review, and checks for the countries each issuer excludes.
2. **First real users:** people who already hold these bonds on Stellar.
3. **Partners:** a ready-made component for wallets and payroll apps.

These are plans, not results.

## Tech stack and layout

Next.js 16, React 19 and TypeScript, hosted on Vercel. Rust with the Soroban SDK for the contract. Stellar SDK and Stellar Wallets Kit. Vitest and Playwright for tests.

```
contracts/snipbond   the Soroban contract and its tests
src/lib              amounts, prices, transactions, Circle, history: no screens in here
src/wallet           test accounts, Varial and xBull, signing, continuing a payment
src/screens          the app: home, pay, savings, activity, contacts
src/server           the test market: free test bonds, limits, and the keeper
src/app              pages, styles and the five market endpoints
tests                unit, testnet, end to end, pictures and speed
docs                 decisions, research and the submission text
```

**Where to start reading:** [`src/lib/pay.ts`](src/lib/pay.ts), then [`src/lib/tx.ts`](src/lib/tx.ts), then [`contracts/snipbond/src/lib.rs`](contracts/snipbond/src/lib.rs). [`docs/STORY.md`](docs/STORY.md) explains the choices we made along the way, and [`docs/RESEARCH.md`](docs/RESEARCH.md) what we checked before we built.

## Credits and license

[SannyDermawan](https://github.com/SannyDermawan) designed and led Snipbond, and built it with AI coding tools.

[MIT](LICENSE). Snipbond uses [Stellar SDK](https://github.com/stellar/js-stellar-sdk) and [Soroban SDK](https://github.com/stellar/rs-soroban-sdk) (Apache 2.0), [Stellar Wallets Kit](https://github.com/Creit-Tech/Stellar-Wallets-Kit) (MIT), [Next.js](https://nextjs.org) and React (MIT), and noble cryptography (MIT). The Fraunces and Geist fonts are under the SIL Open Font License, included in [`public/fonts`](public/fonts). The pictures were made for Snipbond in Blender.

Not financial advice. Not affiliated with any government, Etherfuse, Ondo or Circle.
