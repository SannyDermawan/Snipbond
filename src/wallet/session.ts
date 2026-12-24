import type { Transaction } from "@stellar/stellar-sdk";
import { assetOf, type Code, CODES, keyOf, type Market, sameMarket, USDC } from "../lib/assets";
import { activate, getBalances, PASSPHRASE } from "../lib/horizon";

/** The library that builds and signs transactions is large, so it loads when it is first needed. */
export const signing = async () => {
  const [sdk, tx] = await Promise.all([import("@stellar/stellar-sdk"), import("../lib/tx")]);
  return { ...tx, Keypair: sdk.Keypair, Operation: sdk.Operation, TransactionBuilder: sdk.TransactionBuilder };
};

export type WalletKind = "varial" | "xbull" | "test";
export const WALLET_NAME: Record<WalletKind, string> = {
  varial: "Varial",
  xbull: "xBull",
  test: "Snipbond test account",
};
/** `secret` only exists for a test account, and only in this browser. Wallets keep their own keys. */
export type Session = { kind: WalletKind; address: string; secret?: string };

export class FriendlyError extends Error {
  constructor(
    public title: string,
    message: string,
  ) {
    super(message);
  }
}
const wrongNetwork = (name: string) =>
  new FriendlyError(
    "Switch to testnet",
    `${name} is set to another network. Open ${name}, choose Testnet in its settings, then try again.`,
  );

async function kit(kind: WalletKind) {
  const [{ StellarWalletsKit }, { VarialModule, VARIAL_ID }, { xBullModule, XBULL_ID }, { Networks }] =
    await Promise.all([
      import("@creit.tech/stellar-wallets-kit/sdk"),
      import("@creit.tech/stellar-wallets-kit/modules/varial"),
      import("@creit.tech/stellar-wallets-kit/modules/xbull"),
      import("@creit.tech/stellar-wallets-kit/types"),
    ]);
  StellarWalletsKit.init({ network: Networks.TESTNET, modules: [new VarialModule(), new xBullModule()] });
  StellarWalletsKit.setWallet(kind === "varial" ? VARIAL_ID : XBULL_ID);
  return StellarWalletsKit;
}
const messageOf = (e: unknown) => String((e as { message?: unknown })?.message ?? e);

/** xBull cannot tell us its network, so for xBull the check happens on the signature instead. */
async function checkNetwork(kind: WalletKind, k: Awaited<ReturnType<typeof kit>>) {
  if (kind !== "varial") return;
  const { networkPassphrase } = await k.getNetwork();
  if (networkPassphrase !== PASSPHRASE) throw wrongNetwork("Varial");
}

export async function connect(kind: "varial" | "xbull"): Promise<Session> {
  const k = await kit(kind);
  if (kind === "varial" && !(await k.selectedModule.isAvailable()))
    throw new FriendlyError(
      "Varial is not installed",
      "We could not find Varial in this browser. Install it first, or start with a Snipbond test account instead.",
    );
  let address: string;
  try {
    ({ address } = await k.fetchAddress());
  } catch (e) {
    if (/reject|declin|denied|cancel|clos/i.test(messageOf(e)))
      throw new FriendlyError("Not connected", "You closed the request. Nothing was shared.");
    throw new FriendlyError(
      "Could not connect",
      `${WALLET_NAME[kind]} did not answer. Open it, unlock it, then try again.`,
    );
  }
  await checkNetwork(kind, k);
  return { kind, address };
}

/** Signs with the test account's key, or asks the wallet. The result is checked before it is used. */
export async function sign(s: Session, tx: Transaction): Promise<Transaction> {
  const { Keypair, TransactionBuilder } = await signing();
  if (s.kind === "test") {
    tx.sign(Keypair.fromSecret(s.secret!));
    return tx;
  }
  const k = await kit(s.kind);
  await checkNetwork(s.kind, k);
  const { signedTxXdr } = await k.signTransaction(tx.toXDR(), { networkPassphrase: PASSPHRASE, address: s.address });
  const signed = TransactionBuilder.fromXDR(signedTxXdr, PASSPHRASE) as Transaction;
  const hash = tx.hash();
  if (signed.hash().some((x, i) => x !== hash[i]))
    throw new FriendlyError(
      "Something changed",
      "Your wallet returned a different transaction, so we did not send it.",
    );
  const key = Keypair.fromPublicKey(s.address);
  if (!signed.signatures.some((x) => key.verify(hash, x.signature))) throw wrongNetwork(WALLET_NAME[s.kind]);
  return signed;
}

async function post<T>(path: string, body: object): Promise<T & { market: Market }> {
  const r = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const reply = await r.json().catch(() => null);
  if (!r.ok) {
    const { code, message } = reply?.error ?? {};
    const title =
      code === "stock"
        ? "Out of test bonds"
        : code === "limit"
          ? "That is all for today"
          : code === "trust"
            ? "trust"
            : "That did not work";
    throw new FriendlyError(title, message ?? "The test market did not answer. Please try again.");
  }
  return reply;
}

/** A practice market is only accepted from a server on this same machine. */
function accept(m: Market, published: Market): Market {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  if (m.mode === "local" ? !local : !sameMarket(m, published))
    throw new FriendlyError("Unknown market", "The server offered tokens we do not know.");
  return m;
}
export async function loadMarket(published: Market): Promise<{ market: Market; progress: string }> {
  const r = await fetch("/api/market", { cache: "no-store" });
  if (!r.ok) throw new Error("network");
  const { market, progress } = await r.json();
  return { market: accept(market, published), progress };
}

/** Everything in the server's transaction that touches the new account must be harmless to it. */
function checkOpening(tx: Transaction, me: string, m: Market) {
  const known = new Set([...CODES.map((c) => keyOf(assetOf(m, c))), keyOf(USDC)]);
  const fine = (o: Transaction["operations"][number]) => {
    if ((o.source ?? tx.source) !== me) return o.type === "createAccount";
    return o.type === "changeTrust" && "code" in o.line && known.has(`${o.line.code}:${o.line.issuer}`);
  };
  if (tx.source === me || !tx.operations.every(fine))
    throw new FriendlyError("Unexpected request", "The server sent something we did not ask for, so we stopped.");
}

/** One click: a new key in this browser, then one transaction that opens an empty account. */
export async function createTestAccount(published: Market): Promise<Session> {
  const { Keypair, TransactionBuilder, submit } = await signing();
  const key = Keypair.random();
  const address = key.publicKey();
  for (let i = 0; ; i++) {
    const reply = await post<{ xdr: string }>("/api/account", { address });
    const market = accept(reply.market, published);
    const tx = TransactionBuilder.fromXDR(reply.xdr, PASSPHRASE) as Transaction;
    checkOpening(tx, address, market);
    tx.sign(key);
    try {
      await submit(tx);
      return { kind: "test", address, secret: key.secret() };
    } catch (e) {
      // Another visitor used the same slot first. Ask for a new one.
      if (i >= 4) throw e;
    }
  }
}

/** Collects USDC that was kept in this wallet's name. One approval, and no XLM needed. */
export async function collect(s: Session, id: string, on: (step: "approve" | "send") => void): Promise<string> {
  const { TransactionBuilder, submit } = await signing();
  for (let i = 0; ; i++) {
    const { xdr } = await post<{ xdr: string }>("/api/claim", { address: s.address, id });
    const tx = TransactionBuilder.fromXDR(xdr, PASSPHRASE) as Transaction;
    const mine = tx.operations.filter((o) => (o.source ?? tx.source) === s.address);
    const fine = mine.every(
      (o) =>
        o.type === "endSponsoringFutureReserves" ||
        (o.type === "changeTrust" && "code" in o.line && `${o.line.code}:${o.line.issuer}` === keyOf(USDC)) ||
        (o.type === "claimClaimableBalance" && o.balanceId === id),
    );
    if (tx.source === s.address || !fine)
      throw new FriendlyError("Unexpected request", "The server sent something we did not ask for, so we stopped.");
    on("approve");
    const signed = await sign(s, tx);
    on("send");
    try {
      return await submit(signed);
    } catch (e) {
      // Another visitor used the same slot first. A test account can simply try again.
      if (s.kind !== "test" || i >= 4) throw e;
    }
  }
}

export type AddStep = "activate" | "approve" | "send";
/** Puts free test bonds in the connected account, adding whatever the account still lacks. */
export async function addTestBonds(
  s: Session,
  published: Market,
  code: Code | "ALL",
  cents: number,
  on: (s: AddStep) => void,
) {
  const { buildTx, Operation, submit, toAsset } = await signing();
  for (let i = 0; ; i++) {
    const { market } = await loadMarket(published);
    let b = await getBalances(s.address);
    if (!b.exists) {
      on("activate");
      await activate(s.address);
      b = await getBalances(s.address);
    }
    const wanted = [...(code === "ALL" ? CODES : [code]).map((c) => assetOf(market, c)), USDC];
    const missing = wanted.filter((a) => !(keyOf(a) in b.tokens));
    // USDC is only needed for payments to other networks, so it never causes an approval by itself.
    if (missing.some((a) => a !== USDC)) {
      on("approve");
      const tx = await buildTx(
        s.address,
        missing.map((asset) => Operation.changeTrust({ asset: toAsset(asset) })),
      );
      await submit(await sign(s, tx));
    }
    on("send");
    try {
      const { hash } = await post<{ hash: string }>("/api/add", { address: s.address, code, cents });
      return { hash, market };
    } catch (e) {
      // The server switched to a practice market, so the account needs that market's tokens.
      if (e instanceof FriendlyError && e.title === "trust" && i === 0) continue;
      throw e;
    }
  }
}
