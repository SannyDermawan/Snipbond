# Submission text

**Title:** Snipbond

**Short description:** Putting real-world assets to work: spend your bond savings like cash, while the rest keeps earning. Pay $5 and only $5 of bonds is sold. USDC arrives on 7 networks. No loan.

## Long description

**Spend $5. The other $115 keeps earning.**

Today you have to choose. Bonds earn, but you cannot spend them. Digital dollars pay anyone, but by default they earn nothing.

**With Snipbond you stop choosing.** Say you have $120 in government bonds and buy $5 of food:

1. **You type $5** and approve once.
2. **Snipbond snips off just $5 of bonds** and turns it into dollars.
3. **The food seller has exactly 5.00 USDC** in their wallet in under 10 seconds.
4. **Your other $115 in bonds never moved.** It is still in your wallet, still earning.

No loan. No selling everything first. No money sitting idle "just in case".

**Your best bonds keep working.** Snipbond spends the savings that earn least first, so the rest earns more. If you hold bonds that earn 3.8% and 11.8% a year, your $5 comes from the 3.8% ones. You choose nothing. The order follows the yearly rates the issuers state, before currency moves, so a bond with a higher rate can still lose value in dollars.

**One approval instead of four.** Paying $5 from three bonds with a wallet and a swap takes three sales and a payment, and you work out every amount yourself. With Snipbond you type $5 and approve once.

**The price cannot run away from you.** You sell to live offers on Stellar's own exchange. If a price moves more than 0.5% before the sale, everything is cancelled and you keep your bonds. You can set that limit from 0.1% to 5%.

**From the '26 Mixtape**

| What 2026 shipped | How Snipbond uses it | Proof |
|---|---|---|
| Tokenized bonds and funds | Pay with tokenized government bonds from Etherfuse: USTRY (US), CETES (Mexico), TESOURO (Brazil) and GILTS (UK). USDY in the demo is a test copy, not Ondo's official token. | Payment transactions: [US](https://stellar.expert/explorer/testnet/tx/86e9719183c118a32383cd04c747158d47e223cbfc82f1194a6d56261362f7d4), [Mexico](https://stellar.expert/explorer/testnet/tx/d6bd2ad28855a56757281dd2070410989e8d8a6f449f4e23ee9741e41b996755), [Brazil](https://stellar.expert/explorer/testnet/tx/54c35d5cf5b0e1a22424b54d9566e77c596fc25ff6dea16976210479bd68044e), [UK](https://stellar.expert/explorer/testnet/tx/d402751ebf8e5521a86d2309eabf7ffeed2e5a14b458a701a7b2f32e00d1b258), [all five at once](https://stellar.expert/explorer/testnet/tx/b9f8ad83d9c9466039cd379d4693abb8cd95c00c11852b0af799882fe009caf7) |
| Circle CCTP | Sends USDC to 6 other networks. Paying from US, Mexico or Brazil bonds takes one approval. Other bonds, or a price past your limit, take two. | Cross-network transactions: [US bonds to Solana](https://stellar.expert/explorer/testnet/tx/cb79460025d312a9b3cdc058f319decca24ddaebcbcffed08832b254b4074a27), [Brazil bonds to Arbitrum](https://stellar.expert/explorer/testnet/tx/53d5d38d16b67385cee3075f21557114fad9df1245c8a149e615e4ce9405fa59), [all six networks](https://github.com/SannyDermawan/Snipbond/blob/main/README.md#proof-on-testnet). [Contract tests](https://github.com/SannyDermawan/Snipbond/blob/main/contracts/snipbond/src/test.rs) |
| Varial wallet | You make the payment in Snipbond, using the Varial or xBull wallet you already have. Snipbond prepares the payment, then your wallet pops up so you can confirm it. No new wallet needed. | [Varial test](https://github.com/SannyDermawan/Snipbond/blob/main/tests/e2e/10-varial.spec.ts), [its payment](https://stellar.expert/explorer/testnet/tx/10ec53ed3eb67b75c41add10548e373bd63ba39270b3a4f1b1bdac050d3ee57e). Paid by hand from both: [Varial](https://stellar.expert/explorer/testnet/tx/f90c3b643fae4b9a00de6f73d29a2b2a00d99ff50da84cbef8cd3239d9fc2b97), [xBull](https://stellar.expert/explorer/testnet/tx/bc789386e774e10694f8db2661d13a6f40438117bfa02255ed34f0c28aa8b4a6) |

**Who it is for**

**Made for people who own bonds and still pay for things every day.** People already use digital dollars as everyday money, and some also own tokenized bonds. Today they have to keep a pile of dollars aside for spending, and that pile earns nothing. With Snipbond the pile can go into bonds too. They hold bonds, and pay as usual.

**An example, not a real user.** Bia lives in São Paulo. Each month she puts $200 into tokenized bonds and keeps $600 in digital dollars for the month's spending: rent to her flatmate, dinners with friends, money to her mother. The $200 earns, the $600 waits and earns nothing. With Snipbond the $600 can sit in bonds too, so all $800 earns while it waits, and she still pays every week.

Digital dollars are already big in Brazil, where [over 90% of crypto flows involve stablecoins](https://www.chainalysis.com/blog/latin-america-crypto-adoption-2025/). And people like Bia are already on Stellar. On 27 December 2026, its public ledger showed 766 accounts holding at least $1 of the bonds Snipbond supports, and 237 of them still keep digital dollars beside those bonds, earning nothing. The group is still small. We think one reason is that, until now, a bond could not pay for anything. With Snipbond, their bonds can pay. So they no longer need to keep those dollars idle, and can put them into bonds too. All their money earns, and they still spend as usual.

People already save in digital dollars and get paid in them. But dollars sitting in your own wallet earn nothing by default. The Block estimates that holders give up about $12 billion of interest a year, and a US law passed in 2025 bars issuers from paying it.

Tokenized government bonds do earn. The catch is spending them. Few people accept a bond as payment, so you sell first, wait, then send.

Snipbond puts those real-world assets to work as money you can spend, by joining the sale and the payment.

**More than a wallet with a swap button.** Snipbond is not a wallet, and it does not sell bonds. You connect the wallet you already use and pay with the bonds you already have. A swap changes what you hold. Snipbond gets someone paid.

**What it adds to a plain path payment.** Stellar can already sell one asset and deliver another. Snipbond adds what a person with savings needs:

- It sells the bonds that earn least first, so the best ones keep earning.
- It splits one payment across several bonds, each with its own price limit, in one approval. All of it happens or none of it.
- From US, Mexican and Brazilian bonds, one contract call sells just enough and sends the dollars to someone on Solana, Base, Arbitrum, Ethereum, Polygon or Avalanche. One approval instead of two.

**What makes it effortless, today on testnet**

- Open a test account with one click. It starts with five kinds of free test bonds, so you can pay at once. No wallet or faucet needed.
- Pay any Stellar address. The sale and the payment are one transaction with one approval. If anything fails, nothing is sold.
- Pay a wallet on Solana, Base, Arbitrum, Ethereum, Polygon or Avalanche, with one approval from US, Mexican and Brazilian bonds and two from the others. The other person presses nothing and needs no gas token. It usually takes under 20 seconds to Base, Arbitrum, Ethereum and Polygon, and under 25 seconds to Avalanche and Solana.
- Pay a wallet that has never been used. It cannot hold USDC yet, so the app says why and offers to send XLM of the same value. The other person does nothing.
- Pay in three steps: who, how much, pay. Anyone who wants more control can split evenly, pick bonds or type each amount under See details.
- Save the people you pay. One 0x address can be saved for several networks under one name.
- Copy a receipt link that opens without a wallet or an account.
- See what is sold, the most that can be sold, the fee and what is left before you approve.
- Open every payment on the public record of the network it arrived on.
- See how your bonds did in a week, a month or a year, from real market prices.
- Use it like an app on Android, iPhone, tablets and computers, light or dark.

**How it uses Stellar**

- One Path Payment Strict Receive for each bond, all in one transaction, so the amount that arrives is exact.
- A small Soroban contract that sells US, Mexican and Brazilian bonds on Soroswap and hands the USDC to Circle CCTP with a forwarding request, in one call. It has no owner and never keeps money.
- Official Etherfuse test bonds, Circle's test USDC, and offers on Stellar's own exchange.

**What is a test copy:** all tokens are test tokens with no value. USDY is a practice copy we made, and it is not a government bond. The real GILTS token is on mainnet but has no market there yet, so its mainnet price cannot be checked. We set the test prices ourselves, from real prices with their dates shown. The app also asks Stellar's real network, without sending anything, what the same payment would cost there: on 27 December 2026, $20 from USTRY, CETES or TESOURO lost under $0.01 to the price. Press Check mainnet price on the last screen before you pay to ask about your own payment.

**Not done yet, risks and limits**

- **Testnet only.** The app cannot make a payment on mainnet. It only reads prices there.
- **No audit** of the contract yet.
- **No users yet.** That enough people want this is our assumption. We have not proven it.
- **UK bonds and Ondo dollars** need two approvals to reach another network.
- **Not every wallet can receive USDC.** Its owner has to turn USDC on first, which is a rule of Stellar. Until then the app offers to send XLM of the same value, and XLM moves in price.
- **Bonds can lose value.** Mexican, Brazilian and UK bonds also follow their currency.
- **A thin market means a worse price.** Your limit stops a bad sale, but then you cannot pay from that bond until buyers return.
- **Other networks depend on Circle.** If Circle is late, the app says so and keeps tracking the transfer.
- **The issuers decide who may hold the real bonds.** Etherfuse and Ondo exclude some countries, the United States among them. Before mainnet, Snipbond has to check this for the person who pays.

[Every risk, and what stops it](https://github.com/SannyDermawan/Snipbond#not-done-yet-risks-and-limits)

**Built during the hackathon.** All of Snipbond's code was written after the hackathon opened on 14 December 2026. [The commit history](https://github.com/SannyDermawan/Snipbond/commits/main) starts on 24 December.

**Where do I buy bonds?** You buy bonds from the issuer or on the Stellar market. Snipbond lets you spend them. To try it today, the app gives you free test bonds.

## Links

- Live app: https://snipbond.vercel.app
- Code: https://github.com/SannyDermawan/Snipbond
- Test market stock: https://snipbond.vercel.app/status

## Contract

`CBIOAGIEUTKM5I6UTRNF4G7FQPCMB3GX6IOHZUFKERCG3QPAIFEL3FAC` on Stellar testnet

https://stellar.expert/explorer/testnet/contract/CBIOAGIEUTKM5I6UTRNF4G7FQPCMB3GX6IOHZUFKERCG3QPAIFEL3FAC

## Transactions made with the finished app

| What | Received | Transaction |
|---|---|---|
| US Treasury bond (USTRY), to Stellar | 0.10 USDC | https://stellar.expert/explorer/testnet/tx/86e9719183c118a32383cd04c747158d47e223cbfc82f1194a6d56261362f7d4 |
| Mexican government bond (CETES), to Stellar | 0.02 USDC | https://stellar.expert/explorer/testnet/tx/d6bd2ad28855a56757281dd2070410989e8d8a6f449f4e23ee9741e41b996755 |
| Brazilian government bond (TESOURO), to Stellar | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/54c35d5cf5b0e1a22424b54d9566e77c596fc25ff6dea16976210479bd68044e |
| UK government bond (GILTS), to Stellar | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/d402751ebf8e5521a86d2309eabf7ffeed2e5a14b458a701a7b2f32e00d1b258 |
| Ondo dollar token (USDY, practice copy), to Stellar | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/67db127f04dd6fac93b3245f41b2d636105be50328a11a3852fa71d56fe4a438 |
| All five, split evenly, to Stellar | 5.00 USDC | https://stellar.expert/explorer/testnet/tx/b9f8ad83d9c9466039cd379d4693abb8cd95c00c11852b0af799882fe009caf7 |
| To a wallet nobody had opened | 8.6816104 XLM | https://stellar.expert/explorer/testnet/tx/800cf4635776f44235f26fed3225cd7f0efe7edbb8ce340631fdb768c322e604 |
| US Treasury bond to Solana, one approval | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/cb79460025d312a9b3cdc058f319decca24ddaebcbcffed08832b254b4074a27 |
| US Treasury bond to Base, one approval | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/a419cb9f53b08da1a274f77ff312f6ff8664ad1f24d8b9bd53fa1cad5c5978e9 |
| Brazilian government bond to Arbitrum, one approval | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/53d5d38d16b67385cee3075f21557114fad9df1245c8a149e615e4ce9405fa59 |
| Five bonds to Solana | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/7c5d904eeee9618bd326702be611098bbae168aaaa757903d47ba54171b4e25b |
| Three bonds to Base | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/97614c6d93ebeae43b5ca91820741d34440e205a2a14d420cc5d2ca560e409df |
| Three bonds to Arbitrum | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/c801126b6c7cedc0997125bbd1b569cc8ba62c5ff55a9d5df622cee84627766f |
| Three bonds to Ethereum | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/e10b95ae6cff5ff97ddff7988e8e0daa12d2887bc931de2b8fdad782fcacabbc |
| Three bonds to Polygon | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/a4c154ab4b1c9126230ee79bb93fe312bb889a98a33114d04ba8024cebb08126 |
| Three bonds to Avalanche | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/474ac3ea8bd3e97b7b589afb09359c2668d905c37bfeb371e6ffef3329690dd2 |
| Refused by Stellar in our browser test: a bond went past its price limit, so nothing was sold | nothing | https://stellar.expert/explorer/testnet/tx/5ddda69cc3d73b8eaf1cd0d477c5e7a2070bdd208f99b871d7b4ddb92db315a9 |
| By hand from the Varial wallet: US bonds (USTRY) to Base, one approval | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/f90c3b643fae4b9a00de6f73d29a2b2a00d99ff50da84cbef8cd3239d9fc2b97 |
| By hand from the Varial wallet: Brazilian bonds (TESOURO) to Arbitrum, one approval | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/03cf645aa38345e02105317abe4231be57256a566f2aca076ee14416b6c9dfee |
| By hand from the Varial wallet: all five to Stellar, one approval | 31.76 USDC | https://stellar.expert/explorer/testnet/tx/56d05123bb103a2413cda25a579af535312ff2bfa937a01af4afd734cb712906 |
| By hand from the xBull wallet: US bonds (USTRY) to Stellar, one approval | 5.00 USDC | https://stellar.expert/explorer/testnet/tx/ea0ae445d0997c1429e4f510ae0beb996ce8c1a15a82370fb97d37fc22009178 |
| By hand from the xBull wallet: Brazilian bonds (TESOURO) to Base, one approval | 1.00 USDC | https://stellar.expert/explorer/testnet/tx/bc789386e774e10694f8db2661d13a6f40438117bfa02255ed34f0c28aa8b4a6 |
| By hand from the xBull wallet: four kinds at once to Polygon, two approvals | 15.00 USDC | https://stellar.expert/explorer/testnet/tx/4b49634eb2078199096b22db82b3a9080c5cd659c5b9c22311b6ef5ce7c29b08 |
| By hand from the xBull wallet: three kinds at once to Base, two approvals | 15.37 USDC | https://stellar.expert/explorer/testnet/tx/30dfca1076826158c868e7929a786775f6156f79fe00f97eeb04d538cd192daa |
