/**
 * Deploys the contract to testnet with a fresh throwaway account.
 *   stellar contract build && npx tsx scripts/deploy-contract.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  Address,
  hash,
  Keypair,
  Operation,
  rpc,
  scValToNative,
  TransactionBuilder,
  type xdr,
} from "@stellar/stellar-sdk";
import published from "../src/config/public-market.json";
import { USDC } from "../src/lib/assets";
import { activate, PASSPHRASE } from "../src/lib/horizon";
import { FEE, RPC_URL, toAsset } from "../src/lib/tx";

/** Circle's TokenMessengerMinter on Stellar testnet. */
const MESSENGER = "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP";
const wasm = readFileSync(new URL("../target/wasm32v1-none/release/snipbond.wasm", import.meta.url));
const k = Keypair.random();
const soroban = new rpc.Server(RPC_URL);

async function run(op: xdr.Operation) {
  const source = await soroban.getAccount(k.publicKey());
  const draft = new TransactionBuilder(source, { fee: FEE, networkPassphrase: PASSPHRASE })
    .addOperation(op)
    .setTimeout(120)
    .build();
  const tx = await soroban.prepareTransaction(draft);
  tx.sign(k);
  const sent = await soroban.sendTransaction(tx);
  const done = await soroban.pollTransaction(sent.hash, { attempts: 30 });
  if (done.status !== "SUCCESS") throw new Error(`${sent.hash} ${done.status}`);
  return { hash: sent.hash, value: done.returnValue };
}

await activate(k.publicKey());
const up = await run(Operation.uploadContractWasm({ wasm }));
console.log("wasm", Buffer.from(hash(wasm)).toString("hex"), up.hash);
const made = await run(
  Operation.createCustomContract({
    address: new Address(k.publicKey()),
    wasmHash: hash(wasm),
    salt: crypto.getRandomValues(new Uint8Array(32)),
    constructorArgs: [
      new Address(toAsset(USDC).contractId(PASSPHRASE)).toScVal(),
      new Address(MESSENGER).toScVal(),
      new Address(published.router).toScVal(),
    ],
  }),
);
const contract = String(scValToNative(made.value!));
console.log("contract", contract, made.hash);
const target = new URL("../src/config/public-market.json", import.meta.url);
writeFileSync(
  target,
  `${JSON.stringify({ ...published, contract, earlier: [...published.earlier, published.contract] }, null, 2)}\n`,
);
