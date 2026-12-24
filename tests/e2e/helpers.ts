import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { ed25519 } from "@noble/curves/ed25519.js";
import { Keypair } from "@stellar/stellar-sdk";

/** A testnet account that already accepts USDC. Payments in these tests go here. */
export const PAYEE = "GCPBEK7OL5BN4URW6YVYDUYJ2I32QYF3Y6D2JCTMYPGORLFPOQO4WKGN";
const PICTURES = "out/pictures";
mkdirSync(PICTURES, { recursive: true });

export const picture = (page: Page, name: string, fullPage = false) =>
  page.screenshot({ path: `${PICTURES}/${name}.png`, fullPage });
/** One line per fact, so a run's log can be read without its files. */
export const log = (what: string, facts: object) => console.log(`RESULT ${what} ${JSON.stringify(facts)}`);

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(bytes: Uint8Array) {
  let n = BigInt("0x" + Buffer.from(bytes).toString("hex"));
  let out = "";
  for (; n; n /= 58n) out = B58[Number(n % 58n)] + out;
  return out;
}
/** A new wallet nobody has used, so whatever it holds afterwards came from the payment. */
export const newEvm = () => "0x" + randomBytes(20).toString("hex");
export const newSolana = () => base58(ed25519.getPublicKey(randomBytes(32)));
export const newStellar = () => Keypair.random();

/** Opens a test account with one click and waits until it can pay. Returns the seconds it took. */
export async function openAccount(page: Page) {
  await page.goto("/app");
  const button = page.getByRole("button", { name: "Create a test account" });
  await button.click();
  const from = Date.now();
  await expect(page.getByText("Total savings")).toBeVisible({ timeout: 200_000 });
  return (Date.now() - from) / 1000;
}
export const me = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem("snipbond.session")!) as { address: string }).address);

export async function fill(page: Page, to: string, amount: string, bonds: string[] = []) {
  // Start from Home, so the form never keeps choices from the payment before.
  await page.goto("/app#home");
  await expect(page.getByText("Total savings")).toBeVisible();
  await page.goto("/app#pay");
  await expect(page.getByRole("heading", { name: "Pay", exact: true })).toBeVisible();
  await page.getByLabel("To", { exact: true }).fill(to);
  for (const b of bonds) await page.getByRole("group", { name: "Pay from" }).getByRole("button", { name: b }).click();
  await page.locator("#am").fill(amount);
}
export const review = (page: Page) => page.getByRole("button", { name: "Review payment" }).click();

/** Reviews, confirms and waits for the end. Returns the transaction and the seconds after "Confirm". */
export async function confirm(page: Page, title = "Payment sent") {
  await review(page);
  await page.getByRole("button", { name: "Confirm and pay" }).click();
  const from = Date.now();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText(title, { timeout: 150_000 });
  const seconds = (Date.now() - from) / 1000;
  const href = await page.getByRole("link", { name: "View receipt" }).getAttribute("href");
  return { hash: href!.split("/").pop()!, seconds };
}
export const done = (page: Page) => page.getByRole("button", { name: "Done" }).click();

/** Test bonds are scarce, so each test ends by spending the rare ones back into the market. */
export async function giveBack(page: Page) {
  await fill(page, PAYEE, "2");
  await confirm(page);
  await done(page);
}
