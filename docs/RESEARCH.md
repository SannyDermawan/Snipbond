# What we checked before building

All checks were made on 24 December 2026 unless a line says otherwise.

## Rules and tools

| Checked | Result | Source |
|---|---|---|
| Deadline and judging | 29 December 2026, 20:00 UTC. Working product 30, innovation 25, market fit 25, code quality 20. A public repository, a clear README, and a contract ID or transactions are required. | [Details](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail), [Rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules) (last changed 9 December) |
| Recommended versions | Protocol 30, Stellar CLI 30.0.1, Rust SDK 30.0.0, JS SDK 17.4.0, Node 22.12 or newer. We use these. | [Resources](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/resources) |
| Freighter's new name | The wallet is now called Varial. The kit has a Varial module. | [Stellar](https://stellar.org/blog/foundation-news/freighter-is-now-varial), [Wallets Kit](https://stellarwalletskit.dev) |

## The risky parts, tried first on testnet

| Question | Result |
|---|---|
| Can one transaction sell five bonds and pay an exact amount? | Yes. $5.00 arrived from five bonds with one signature in about 5 seconds. |
| Does one bad part cancel the rest? | Yes. With one limit set too low the network answered `op_over_source_max` and no balance changed. |
| Can a payment to another network take two approvals? | Yes, with our contract. From USTRY, CETES and TESOURO it takes one, because the contract sells them on Soroswap in the same call. For the others the sale is a classic operation, and that cannot share a transaction with a contract call. |
| Do official bond tokens work for that, not only practice tokens? | Yes, on all six networks. |
| Does a test market of our own work for all five assets? | Yes. The price goes through a token of ours called ROUTE, so nobody else's old offers can change it. |
| Is there still stock after 20 new accounts pay? | Yes. 20 of 20 opened and paid $5. Sold bonds go back to the market. |
| How much test XLM does a new account need? | 40. The first Solana transfer cost 5.3 XLM because it extends storage. Later ones cost about 0.003. |

## Sources of data

| Checked | Result | Source |
|---|---|---|
| Bond prices | Etherfuse needs a login for its API, so the app does not call it. We copied trade prices from Stellar mainnet with their dates into `src/config/prices.json`. | [Etherfuse docs](https://docs.etherfuse.com) |
| GILTS price | No USDC market found on mainnet. We use the issuer's published price of 27 October 2026. | Same |
| USDY | A dollar token backed by US Treasuries and bank deposits, not a government bond. | [Ondo docs](https://docs.ondo.finance/general-access-products/usdy/basics) |
| Circle contracts and USDC addresses | All seven match Circle's lists for test networks. | [Circle](https://developers.circle.com/cctp/references/stellar-contracts) |
| Horizon request limit | 3,600 an hour for each IP address. Browsers call Horizon directly, so each visitor has their own limit. | [Stellar](https://developers.stellar.org/docs/data/apis/horizon/api-reference/structure/rate-limiting) |
| Circle API limit | 40 requests a second, then a five minute pause. The app asks once every 2 seconds, or every 6 in Activity. | [Circle](https://developers.circle.com/cctp/technical-guide) |
| Soroban RPC test server limit | We found no published number. | |
| The name | One web search found no company, app or trademark called Snipbond. This is not a legal search. | |

## Who holds these assets on Stellar

Read from the public ledger of Stellar mainnet through [Horizon](https://horizon.stellar.org/assets) on 27 December 2026 at 02:13 UTC. We took the issuers from [Etherfuse](https://etherfuse.com/.well-known/stellar.toml) and [Ondo](https://ondo.finance/.well-known/stellar.toml), then read the balances of all 4,555 accounts that had opened any Etherfuse bond or USDY.

| Asset | Accounts that opened it | Accounts holding any | Accounts holding at least $1 | Tokens in circulation | Value, our estimate |
|---|---|---|---|---|---|
| USDY | 3,483 | 715 | 482 | 469,710,427 | $541.5 million |
| USTRY | 1,215 | 283 | 169 | 11,168,951 | $12.1 million |
| CETES | 1,439 | 392 | 207 | 35,284,906 | $2.1 million |
| TESOURO | 224 | 92 | 48 | 933,910 | $214,000 |
| GILTS | 25 | 3 | 1 | 3,708 | about $5,000 |

- **766 accounts** hold at least $1 of these five together. **237 of them** also hold at least $1 of Circle's USDC. An account that holds several of them is counted once.
- Dollar values use the closing prices of 23 December 2026 on Stellar's exchange. GILTS has no market against USDC there, so we used our test price.
- The amounts are small: the middle account holds about $13. A few very large accounts hold almost all of the value.
- An account is not always one person. It can belong to an exchange or a company, and one person can have several. Many USDY accounts hold the same round amount, so we think some came from reward programs.
- Bonds kept in lending contracts or on exchanges are not counted for each person. More than half of all CETES is held by contracts.
- USDY is not a government bond.
- [Bitquery](https://bitquery.io/investigations/stellar-real-world-assets) counted 684 holders of USDY and 280 of USTRY in September 2026, close to our 715 and 283.
- We found no holder counts for Stellar published by Etherfuse or Ondo.

## News, opened again before writing

| Article | What it supports | What we do not claim |
|---|---|---|
| [The Block, 17 February 2026](https://www.theblock.co/news/markets/2026-02-17-cryptos-300-billion-stablecoin-supply-is-increasingly-used-as-everyday-money-global-study-finds-390057) | People save in digital dollars and get paid in them. Survey of 4,658 adults in 15 countries. | It was made by BVNK with Coinbase and Artemis, among people who use or may use crypto. It is not about everyone. |
| [The Block, 24 September 2026](https://www.theblock.co/newsletters/tokenization-briefing/2026-09-24-stablecoin-holders-are-foregoing-12-billion-a-year-in-yield-heres-why-416286) | Holders give up about $12 billion a year. | It is an estimate: about $310 billion times 4%. Some exchanges do pay rewards. |
| [Chainalysis, Latin America 2025](https://www.chainalysis.com/blog/latin-america-crypto-adoption-2025/) | Officials report that over 90% of Brazilian crypto flows are related to stablecoins. | It is a share of flows, not of people, and not all of it is payments. |
| [Chainalysis, North America 2026](https://www.chainalysis.com/blog/north-america-crypto-adoption-2026/) | Most tokenized US Treasury value that can be placed on a map is outside the US: Italy 29.9%, Portugal 18.8%, Singapore 18.2%, the US 10.5%. | It leaves out holdings without a known place, and a few large holders make up much of the value. It says nothing about who pays with them. |
| [investingLive, 7 October 2026](https://investinglive.com/cryptocurrency/stablecoins-have-a-12-billion-yield-problem-and-nobody-is-talking-about-it/) | A second estimate, about $12.3 billion. USDC does not pay holders the interest on its reserves. | It measures the same thing, so the two are never added together. |
| [Congressional Research Service, 6 March 2026](https://www.everycrsreport.com/reports/IF13174.html) | The GENIUS Act, passed in July 2025, bars issuers from paying interest just for holding. | It is US law and covers issuers, not everyone. |
| [24/7 Wall St., 25 September 2026](https://247wallst.com/investing/cryptocurrency/2026/09/25/stellar-now-hosts-2-75-billion-in-tokenized-real-world-assets-what-does-it-mean-for-xlm-holders/) | $2.75 billion in tokenized assets on Stellar, most not actively traded. | Less than 10% is a share of money in apps, not of holders. |
| [European Central Bank, April 2026](https://www.ecb.europa.eu/press/financial-stability-publications/macroprudential-bulletin/html/ecb.mpbu202604_04.en.html) | Cashing out with an issuer can follow office hours and be delayed. | It is about money market funds, which are similar but not the same. Its warning about thin markets applies to us too. |
| [DefiLlama](https://defillama.com/stablecoins) and RWA.xyz ([US](https://app.rwa.xyz/treasuries), [other countries](https://app.rwa.xyz/government-bonds), [Stellar](https://app.rwa.xyz/networks/stellar)), 30 December 2026 | $277.2 billion in stablecoins. $15.63 billion in tokenized US Treasury funds, about $1.8 billion of it on Stellar, and $0.80 billion in other government debt. | Most of the US funds on Stellar are not ones Snipbond supports. Some stablecoins do pay their holders. |
| [Sullivan & Cromwell on the GENIUS Act](https://www.sullcrom.com/SullivanCromwell/_Assets/PDFs/Memos/GENIUS-Act-Enacted.pdf) | It takes effect on 18 January 2027 at the latest. | The interest rule is from the Congressional Research Service page above. |
| [Hargreaves Lansdown, 17 August 2026](https://www.hl.co.uk/news/hl-analysis-inactivity-costs-uk-savers-billions-in-missed-interest-each-year) | UK savers miss about £12 billion a year. | The cause there is not switching accounts, not needing to pay. |

None of these shows that people want Snipbond.
