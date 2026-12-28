import { readFileSync } from "node:fs";
import { hmac } from "@noble/hashes/hmac.js";
import { sha512 } from "@noble/hashes/sha2.js";
import { mnemonicToSeedSync } from "@scure/bip39";
import { Asset, Horizon, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";

const { market } = JSON.parse(readFileSync("src/config/public-market.json", "utf8")) as {
  market: { maker: string; issuers: Record<string, string> };
};
const OURS = [
  ...Object.entries(market.issuers).map(([code, issuer]) => new Asset(code, issuer)),
  new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"),
];

/**
 * Official test bonds are scarce and nobody can print more. So whatever a test account still has goes back to the
 * public market when the tests end, passed or failed, and the account is closed. Otherwise our own tests would
 * empty the market for the people who try the app.
 */
export async function giveBack(key: Keypair) {
  const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
  const load = () => horizon.loadAccount(key.publicKey());
  const first = await load().catch((e) => (e?.response?.status === 404 ? null : Promise.reject(e)));
  if (!first) return "never opened";
  const amountOf = (a: Asset) =>
    first.balances.find((b) => "asset_code" in b && b.asset_code === a.code && b.asset_issuer === a.issuer)?.balance;
  const held = OURS.filter((a) => amountOf(a) !== undefined);
  const destination = market.maker;
  const send = held
    .filter((a) => Number(amountOf(a)))
    .map((asset) => Operation.payment({ destination, asset, amount: amountOf(asset)! }));
  // The XLM goes back too, by closing the account. That fails if it still keeps something for somebody.
  const close = [...held.map((asset) => Operation.changeTrust({ asset, limit: "0" })), Operation.accountMerge({ destination })];
  for (const ops of [[...send, ...close], send]) {
    if (!ops.length) return "empty";
    try {
      const tx = new TransactionBuilder(await load(), { fee: "10000", networkPassphrase: Networks.TESTNET });
      for (const o of ops) tx.addOperation(o);
      const built = tx.setTimeout(120).build();
      built.sign(key);
      await horizon.submitTransaction(built);
      return ops === send ? "bonds returned" : "all returned";
    } catch (e) {
      if (ops === send) throw e;
    }
  }
}

/** The first account a wallet makes from its recovery words (SEP-5). */
export function firstAccount(words: string) {
  let I = hmac(sha512, new TextEncoder().encode("ed25519 seed"), mnemonicToSeedSync(words));
  for (const index of [44, 148, 0]) {
    const data = new Uint8Array(37);
    data.set(I.slice(0, 32), 1);
    new DataView(data.buffer).setUint32(33, index + 0x80000000);
    I = hmac(sha512, I.slice(32), data);
  }
  return Keypair.fromRawEd25519Seed(Buffer.from(I.slice(0, 32)));
}
