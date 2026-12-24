/**
 * Runs the public test market. Only the maintainer needs this; judges and developers do not.
 *   npm run market setup    create the market once, writes keys to $MARKET_KEYS (outside the repo)
 *   npm run market status   stock, prices and USDC left
 *   npm run market fund     add free test XLM to the market
 *   npm run market reprice  update offers from src/config/prices.json
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk";
import prices from "../src/config/prices.json";
import published from "../src/config/public-market.json";
import { assetOf, type Code, CODES, keyOf, type Market, PUBLIC_MARKET, routeOf, USDC as USDC_TOKEN } from "../src/lib/assets";
import { activate, failureOf, getBalances } from "../src/lib/horizon";
import { usdFromRate } from "../src/lib/money";
import { getQuotes, maxAdd } from "../src/lib/quotes";
import { buildTx, submit, toAsset } from "../src/lib/tx";
import { buyOps, channelOps, existingOffers, offerOps } from "../src/server/engine";

const USDC = toAsset(USDC_TOKEN);
const file = process.env.MARKET_KEYS;
const usd = Object.fromEntries(CODES.map((c) => [c, prices.bonds[c].usd])) as Record<Code, string>;

function keys(): { maker: string; issuer: string } {
  if (!file) throw new Error("Set MARKET_KEYS to a file outside this repo.");
  return JSON.parse(readFileSync(file, "utf8"));
}

async function send(k: Keypair, label: string, ops: Parameters<typeof buildTx>[1], extra: Keypair[] = []) {
  const tx = await buildTx(k.publicKey(), ops);
  tx.sign(k, ...extra);
  console.log(label, await submit(tx));
}

/** More free XLM: open spare accounts with the public faucet and merge them into the maker. */
async function fund(maker: Keypair) {
  const spare = Array.from({ length: 5 }, () => Keypair.random());
  for (const s of spare) await activate(s.publicKey());
  const merges = spare.map((s) => Operation.accountMerge({ source: s.publicKey(), destination: maker.publicKey() }));
  await send(maker, "merge spare XLM", merges, spare);
}

async function setup() {
  if (!file) throw new Error("Set MARKET_KEYS to a file outside this repo.");
  if (!existsSync(file)) {
    const fresh = { maker: Keypair.random().secret(), issuer: Keypair.random().secret() };
    writeFileSync(file, JSON.stringify(fresh), { mode: 0o600 });
  }
  const k = keys();
  const maker = Keypair.fromSecret(k.maker);
  const issuer = Keypair.fromSecret(k.issuer);
  const me = maker.publicKey();
  await Promise.all([activate(me), activate(issuer.publicKey())]);
  const market: Market = {
    ...PUBLIC_MARKET,
    maker: me,
    routeIssuer: issuer.publicKey(),
    issuers: { ...PUBLIC_MARKET.issuers, USDY: issuer.publicKey() },
  };
  const { mode: _mode, ...saved } = market;
  const target = new URL("../src/config/public-market.json", import.meta.url);
  writeFileSync(target, `${JSON.stringify({ ...published, market: saved }, null, 2)}\n`);

  await fund(maker);

  const route = toAsset(routeOf(market));
  const usdy = toAsset(assetOf(market, "USDY"));
  const trusted = [route, USDC, ...CODES.map((c) => toAsset(assetOf(market, c)))];
  await send(
    maker,
    "trustlines and practice tokens",
    [
      ...trusted.map((asset) => Operation.changeTrust({ asset })),
      Operation.payment({ source: issuer.publicKey(), destination: me, asset: route, amount: "1000000000" }),
      Operation.payment({ source: issuer.publicKey(), destination: me, asset: usdy, amount: "1000000" }),
    ],
    [issuer],
  );
  await send(maker, "channels", channelOps(maker, "60"));
  await send(maker, "buy test USDC", [await buyOps(me, USDC, "15000", 0.1)]);

  // Official test bonds are scarce, so take what we need and leave the rest for others.
  const buy = async (code: Code, amount: string, from: Asset, max: string) => {
    const op = Operation.pathPaymentStrictReceive({
      sendAsset: from,
      sendMax: max,
      destination: me,
      destAsset: toAsset(assetOf(market, code)),
      destAmount: amount,
    });
    try {
      await send(maker, `buy ${amount} ${code}`, [op]);
    } catch (e) {
      console.log(`buy ${code} failed`, JSON.stringify(failureOf(e)));
    }
  };
  await buy("USTRY", "9.5", USDC, "12");
  await buy("TESOURO", "10000", USDC, "2100");
  await buy("GILTS", "400", Asset.native(), "900");
  try {
    await send(maker, "buy CETES", [await buyOps(me, toAsset(assetOf(market, "CETES")), "12000")]);
  } catch (e) {
    console.log("buy CETES failed", JSON.stringify(failureOf(e)), (e as Error).message);
  }
  await reprice(market);
}

async function reprice(market: Market = PUBLIC_MARKET) {
  const maker = Keypair.fromSecret(keys().maker);
  const b = await getBalances(market.maker);
  // Part of the XLM pays people who cannot hold USDC yet. The rest opens test accounts.
  const amounts = { usdc: b.tokens[keyOf(USDC_TOKEN)], xlm: String(Math.floor(Number(b.xlm) * 0.6)) };
  const old = await existingOffers(market.maker);
  await send(maker, "offers", offerOps(market, usd, prices.xlm.usd, amounts, old));
  await status(market);
}

async function status(market: Market = PUBLIC_MARKET) {
  const q = await getQuotes(market);
  const max = maxAdd(q);
  console.log("USDC left", Number(q.usdc) / 1e7, "XLM left", Number(q.xlm?.left ?? 0) / 1e7);
  for (const c of CODES) {
    const b = q.bonds[c];
    const line = b
      ? `$${usdFromRate(b.rate).toFixed(6)} stock ${Number(b.stock) / 1e7} max add $${max[c] / 100}`
      : "no route";
    console.log(c, line);
  }
}

const commands: Record<string, () => Promise<void>> = { 
  setup,
  fund: () => fund(Keypair.fromSecret(keys().maker)),
  status: () => status(),
  reprice: () => reprice(),
};
const run = commands[process.argv[2] ?? ""];
if (run) {
  run().catch((e) => {
    console.error(e.message, JSON.stringify(failureOf(e)));
    process.exitCode = 1;
  });
} else {
  console.log("Use: npm run market setup | fund | status | reprice");
}
