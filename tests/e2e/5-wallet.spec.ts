import { expect, type Page, test } from "@playwright/test";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { confirm, done, fill, log, PAYEE, picture } from "./helpers";

/**
 * Stands in for the Varial browser extension: it answers the same window messages the real
 * extension answers, with a key made for this test. It checks our side of the conversation.
 * It does not replace trying the real extension.
 */
const TESTNET = "Test SDF Network ; September 2015";
const MAINNET = "Public Global Stellar Network ; September 2015";
async function fakeWallet(page: Page, key: Keypair) {
  const wallet = { network: TESTNET, reject: false, asked: 0 };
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
        if (wallet.reject) return refused;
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
  await expect(page.getByText("We could not find Varial in this browser.")).toBeVisible();
  await picture(page, "error-no-wallet");
});

test("a Varial-style wallet connects, gets test bonds and pays", async ({ page }) => {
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

  // A connected wallet without test bonds is offered them at once.
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Your Varial wallet");
  await picture(page, "app-wallet-empty");
  await dialog.getByRole("button", { name: "Add test bonds" }).click();
  await expect(dialog.getByRole("heading")).toHaveText("Added", { timeout: 90_000 });
  expect(wallet.asked).toBe(1);
  await done(page);

  await fill(page, PAYEE, "2");
  wallet.reject = true;
  await page.getByRole("button", { name: "Review payment" }).click();
  await expect(dialog).toContainText("1 in your wallet");
  await page.getByRole("button", { name: "Confirm and pay" }).click();
  await expect(dialog.getByRole("heading")).toHaveText("You did not approve it");
  await picture(page, "error-rejected");
  await page.getByRole("button", { name: "Review again" }).click();
  wallet.reject = false;
  log("wallet", await confirm(page));
  await done(page);
});
