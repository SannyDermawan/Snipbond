import { expect, type Page } from "@playwright/test";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { confirm, done, fill, giveBack, heading, log, newEvm, newStellar, onStellar, openAccount, pay, PAYEE, payFrom, picture, review, STARTS_WITH, test } from "./helpers";

/**
 * Stands in for the Varial browser extension: it answers the same window messages the real
 * extension answers, with a key made for this test. It checks our side of the conversation.
 * It does not replace trying the real extension.
 */
const TESTNET = "Test SDF Network ; September 2015";
const MAINNET = "Public Global Stellar Network ; September 2015";
async function fakeWallet(page: Page, key: Keypair) {
  const wallet = { network: TESTNET, reject: false, rejectSigning: false, asked: 0 };
  await page.exposeFunction("__wallet", (m: { type: string; transactionXdr?: string }) => {
    const refused = { apiError: { code: -4, message: "The user rejected this request." } };
    switch (m.type) {
      case "REQUEST_CONNECTION_STATUS":
        return { isConnected: true };
      case "REQUEST_ACCESS":
      case "REQUEST_PUBLIC_KEY":
        return wallet.reject ? refused : { publicKey: key.publicKey() };
      case "REQUEST_NETWORK_DETAILS":
        return { networkDetails: { network: "TESTNET", networkUrl: "", networkPassphrase: wallet.network } };
      case "REQUEST_ALLOWED_STATUS":
      case "SET_ALLOWED_STATUS":
        return { isAllowed: true };
      case "SUBMIT_TRANSACTION": {
        wallet.asked++;
        if (wallet.reject || wallet.rejectSigning) return refused;
        const tx = TransactionBuilder.fromXDR(m.transactionXdr!, TESTNET);
        tx.sign(key);
        return { signedTransaction: tx.toXDR(), signerAddress: key.publicKey() };
      }
    }
    return {};
  });
  await page.addInitScript(() => {
    window.addEventListener("message", async (e) => {
      if (e.data?.source !== "FREIGHTER_EXTERNAL_MSG_REQUEST") return;
      const ask = (window as unknown as { __wallet: (m: unknown) => Promise<object> }).__wallet;
      const { messageId, ...m } = e.data;
      window.postMessage(
        { source: "FREIGHTER_EXTERNAL_MSG_RESPONSE", messagedId: messageId, ...(await ask(m)) },
        location.origin,
      );
    });
  });
  return wallet;
}

test("says so when Varial is not installed", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: /Varial/ }).click();
  await expect(page.getByText("This page cannot see Varial yet.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Get Varial" })).toBeVisible();
  await picture(page, "error-no-wallet");
  // One press loads the page again and asks again by itself.
  await page.getByRole("button", { name: "Reload and try again" }).click();
  await expect(page.getByText("Waiting for Varial.")).toBeVisible();
  await expect(page.getByText("This page cannot see Varial yet.")).toBeVisible();
});

test("a Varial-style wallet connects, gets its bonds once and pays", async ({ page }) => {
  const wallet = await fakeWallet(page, Keypair.random());
  const connect = page.getByRole("button", { name: /Varial/ });
  await page.goto("/app");

  wallet.reject = true;
  await connect.click();
  await expect(page.getByText("You closed the request.")).toBeVisible();
  wallet.reject = false;
  wallet.network = MAINNET;
  await connect.click();
  await expect(page.getByText("Varial is set to another network.")).toBeVisible();
  await picture(page, "error-wrong-network");
  wallet.network = TESTNET;
  await connect.click();

  // The first time, one approval opens the wallet for the bonds and the starter set arrives.
  await expect(page.locator("[data-total]")).toHaveText(STARTS_WITH, { timeout: 90_000 });
  expect(wallet.asked).toBe(1);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCount(0);
  await picture(page, "app-wallet-new");

  // Connecting again asks for nothing and adds nothing.
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await connect.click();
  await expect(page.locator("[data-total]")).toHaveText(STARTS_WITH);
  expect(wallet.asked).toBe(1);

  // No signature is asked for before the sender agrees to XLM.
  await fill(page, newStellar().publicKey(), "1");
  await review(page);
  await dialog.getByRole("button", { name: "Go back" }).click();
  expect(wallet.asked).toBe(1);

  await fill(page, PAYEE, "2");
  wallet.reject = true;
  await review(page);
  await dialog.getByRole("button", { name: /^Pay \$/ }).click();
  await expect(heading(page)).toHaveText("You did not approve it");
  await picture(page, "error-rejected");
  await page.getByRole("button", { name: "Review again" }).click();
  wallet.reject = false;
  log("wallet", await confirm(page));
  await done(page);

  // US bonds are sold and sent to another network with one approval. Ondo dollars take two.
  for (const [bond, asks] of [
    ["USTRY", "once"],
    ["USDY", "twice"],
  ]) {
    const before = wallet.asked;
    await fill(page, newEvm(), "1", [bond]);
    await page.getByRole("group", { name: "Network" }).getByRole("button", { name: "Base" }).click();
    await review(page);
    await expect(dialog).toContainText("Your wallet asks you " + asks);
    if (asks === "once") await picture(page, "app-once");
    log("wallet " + asks, await pay(page));
    expect(wallet.asked - before).toBe(asks === "once" ? 1 : 2);
    await done(page);
  }
});

test("a wallet that says no to the bonds is connected all the same", async ({ page }) => {
  const wallet = await fakeWallet(page, Keypair.random());
  wallet.rejectSigning = true;
  await page.goto("/app");
  await page.getByRole("button", { name: /Varial/ }).click();
  await expect(page.getByText("Connected, without the free test bonds")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("[data-total]")).toHaveText("$0.00");
  wallet.rejectSigning = false;
  await page.getByRole("button", { name: "Get free test bonds" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Varial will ask you to approve");
  await dialog.getByRole("button", { name: "Add test bonds" }).click();
  await expect(heading(page)).toHaveText("Your test bonds are here", { timeout: 90_000 });
});

test("USDC kept for a new wallet is collected with one approval, or taken back", async ({ browser }) => {
  const sender = await browser.newPage();
  await openAccount(sender);
  const dialog = sender.getByRole("dialog");
  const key = Keypair.random();
  const keep = async (to: string) => {
    await fill(sender, to, "1");
    await review(sender);
    await dialog.getByText("It must be USDC").click();
    await dialog.getByRole("button", { name: "Keep USDC for them" }).click();
    return pay(sender, "Waiting for them");
  };
  await sender.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const sent = await keep(key.publicKey());
  await picture(sender, "app-kept");
  await dialog.getByRole("button", { name: "Copy the link for them" }).click();
  const link = await sender.evaluate(() => navigator.clipboard.readText());
  await done(sender);

  // The receiver: a wallet that was never opened and holds no XLM.
  const page = await browser.newPage();
  await fakeWallet(page, key);
  await page.goto(new URL(link).pathname);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("$1.00 is waiting for you");
  await picture(page, "claim");
  await page.getByRole("button", { name: /Varial/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("It is yours", { timeout: 60_000 });
  const collected = (await page.getByRole("link", { name: "View on Stellar" }).getAttribute("href"))!.split("/").pop();
  expect((await onStellar(key.publicKey()))!.usdc).toBe("1.0000000");
  log("kept", { to: key.publicKey(), sent: sent.hash, collected });
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Already collected");
  await page.close();

  await keep(newStellar().publicKey());
  await done(sender);
  await sender.goto("/app#activity");
  await sender.getByRole("button", { name: /Waiting for them to collect/ }).click();
  await dialog.getByRole("button", { name: "Take it back" }).click();
  await expect(sender.getByText("$1.00 is back in your wallet as USDC")).toBeVisible();

  // Those dollars can pay someone, without selling a bond.
  await sender.goto("/app#home");
  await expect(sender.getByText("Digital dollars").first()).toBeVisible();
  await fill(sender, PAYEE, "1");
  await payFrom(sender, ["Digital dollars"]);
  await confirm(sender);
  await done(sender);
  await giveBack(sender);
  await sender.close();
});
