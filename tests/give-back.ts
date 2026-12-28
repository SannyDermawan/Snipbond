import { hmac } from "@noble/hashes/hmac.js";
import { sha512 } from "@noble/hashes/sha2.js";
import { Account, Asset, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { mnemonicToSeedSync } from "@scure/bip39";
import { assetOf, CODES, PUBLIC_MARKET, USDC } from "../src/lib/assets";
import { getBalances, loadAccount, PASSPHRASE } from "../src/lib/horizon";
import { FEE, submit, toAsset } from "../src/lib/tx";

/**
 * Official test bonds are scarce and nobody can print more. So whatever a test account still has goes back to the
 * public market when the tests end, passed or failed, and the account is closed. Otherwise our own tests would
 * empty the market for the people who try the app.
 */
export async function giveBack(key: Keypair) {
  const me = key.publicKey();
  const b = await getBalances(me);
  if (!b.exists) return "never opened";
  const ours = [...CODES.map((c) => assetOf(PUBLIC_MARKET, c)), USDC].filter((t) => `${t.code}:${t.issuer}` in b.tokens);
  const destination = PUBLIC_MARKET.maker;
  const send = ours
    .map((t) => ({ asset: toAsset(t), amount: b.tokens[`${t.code}:${t.issuer}`] }))
    .filter((p) => Number(p.amount))
    .map((p) => Operation.payment({ destination, ...p }));
  // The XLM goes back too, by closing the account. That fails if it still keeps something for somebody.
  const close = [...ours.map((t) => Operation.changeTrust({ asset: new Asset(t.code, t.issuer), limit: "0" })), Operation.accountMerge({ destination })];
  for (const ops of [[...send, ...close], send]) {
    if (!ops.length) return "empty";
    try {
      const { sequence } = await loadAccount(me);
      const tx = new TransactionBuilder(new Account(me, sequence), { fee: FEE, networkPassphrase: PASSPHRASE });
      for (const o of ops) tx.addOperation(o);
      const built = tx.setTimeout(120).build();
      built.sign(key);
      await submit(built);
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
