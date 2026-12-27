import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { test as base, expect, type Page } from "@playwright/test";
import { ed25519 } from "@noble/curves/ed25519.js";
import { Account, Keypair, MuxedAccount } from "@stellar/stellar-sdk";

/** A testnet account that already accepts USDC. Payments in these tests go here. */
export const PAYEE = "GCPBEK7OL5BN4URW6YVYDUYJ2I32QYF3Y6D2JCTMYPGORLFPOQO4WKGN";
/** The same account with a customer number in it, and one whose account was never opened. */
export const muxed = () => {
  const withNumber = (g: string) => new MuxedAccount(new Account(g, "0"), "12345").accountId();
  return { to: withNumber(PAYEE), inactive: withNumber(Keypair.random().publicKey()) };
};
const PICTURES = "out/pictures";
mkdirSync(PICTURES, { recursive: true });

export const picture = (page: Page, name: string, fullPage = false) =>
  page.screenshot({ path: `${PICTURES}/${name}.png`, fullPage });
/** One line per fact, so a run's log can be read without its files. */
export const log = (what: string, facts: object) => console.log(`RESULT ${what} ${JSON.stringify(facts)}`);

/** When a test fails, its log says what the page was showing. */
export const test = base.extend({
  page: async ({ page }, use, info) => {
    const problems: string[] = [];
    page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
    await use(page);
    if (info.status !== info.expectedStatus)
      log("page", { problems, text: await page.locator("body").innerText().catch(() => "gone") });
  },
});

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

const total = (page: Page) => page.locator("[data-total]");
/** Opens an empty test account. Returns the seconds it took. */
export async function createAccount(page: Page) {
  await page.goto("/app");
  await page.getByRole("button", { name: "Create a test account" }).click();
  const from = Date.now();
  await expect(total(page)).toHaveText("$0.00", { timeout: 200_000 });
  return (Date.now() - from) / 1000;
}
/** Gets the free mix of test bonds the way a new visitor does. Returns the seconds it took. */
export async function addMix(page: Page) {
  await page.getByRole("button", { name: "Get free test bonds" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Add test bonds" }).click();
  const from = Date.now();
  await expect(dialog.getByRole("heading")).toHaveText("Your test bonds are here", { timeout: 200_000 });
  return (Date.now() - from) / 1000;
}
export async function notNow(page: Page) {
  await page.getByRole("button", { name: "Not now" }).click();
  // Until the sheet has slid away, the page behind it takes no typing.
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
/** Adds the most one request can take of a bond. The mix alone is $10, too little for a file full of payments. */
async function addMore(page: Page, code: string) {
  await page.goto("/app#savings");
  await page.getByRole("main").getByRole("button", { name: "Add test bonds" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Which ones?").selectOption(code);
  await expect(dialog.getByLabel("Worth how much?")).toHaveValue("10.00");
  await dialog.getByRole("button", { name: "Add test bonds" }).click();
  await expect(heading(page)).toHaveText("Your test bonds are here", { timeout: 200_000 });
  await notNow(page);
  await page.goto("/app#home");
}
export async function openAccount(page: Page, more: string[] = []) {
  await createAccount(page);
  await addMix(page);
  await notNow(page);
  for (const code of more) await addMore(page, code);
  await expect(total(page)).not.toHaveText("$0.00");
}
export const me = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem("snipbond.session")!) as { address: string }).address);
export const BOND: Record<string, string> = {
  USTRY: "US government bonds",
  CETES: "Mexican government bonds",
  TESOURO: "Brazilian government bonds",
  GILTS: "UK government bonds",
  USDY: "Ondo dollar token",
};

export async function fill(page: Page, to: string, amount: string, bonds: string[] = []) {
  // Start from Home, so the form never keeps choices from the payment before.
  await page.goto("/app#home");
  await expect(total(page)).toBeVisible();
  await page.goto("/app#pay");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pay");
  await page.getByLabel("How much?").fill(amount);
  await page.getByLabel("Who are you paying?").fill(to);
  if (bonds.length) await payFrom(page, bonds.map((b) => BOND[b]));
}
/** The button that goes on to the last check. */
export const next = (page: Page) => page.locator(".go > .btn, .band .line > .btn");
/** The sheet that says which bonds pay. */
export async function details(page: Page) {
  await page.getByRole("button", { name: "See details" }).click();
  await expect(heading(page)).toHaveText(/^Where the .+ comes from$/);
}
export async function closeDetails(page: Page) {
  await page.locator("dialog .sheet > .btn.a").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
export const picks = (page: Page) => page.getByRole("dialog").locator(".picks").getByRole("checkbox");
/** Leaves only these ticked. */
export async function payFrom(page: Page, names: string[]) {
  await details(page);
  for (const box of await picks(page).all()) {
    const wanted = names.includes(await box.locator("b").innerText());
    if ((await box.isChecked()) !== wanted) await box.click();
  }
  await closeDetails(page);
}
/** The wallet the payment goes to, once the app has recognised the address. */
export const goesTo = (page: Page, to: string) => expect(page.locator("[data-to]")).toHaveAttribute("data-to", to);
export const review = (page: Page) => next(page).click();
export const heading = (page: Page) => page.getByRole("dialog").getByRole("heading", { level: 2 });

/** Reviews, confirms and waits for the end. Returns the transaction and the seconds after "Pay". */
export async function confirm(page: Page, title = "Payment sent") {
  await review(page);
  return pay(page, title);
}
export async function pay(page: Page, title = "Payment sent") {
  await page.getByRole("dialog").getByRole("button", { name: /^Pay \$/ }).click();
  const from = Date.now();
  await expect(heading(page)).toHaveText(title, { timeout: 150_000 });
  const seconds = (Date.now() - from) / 1000;
  const href = await page.getByRole("link", { name: "View on Stellar" }).getAttribute("href");
  return { hash: href!.split("/").pop()!, seconds };
}
export const done = async (page: Page) => {
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
};

/**
 * Official test bonds are scarce and nobody can print more, so each test ends by selling the rare ones
 * back to the market. Otherwise our own tests would empty it for the people who try the app.
 */
export async function giveBack(page: Page) {
  await page.goto("/app#savings");
  await page.reload();
  const rare = ["USTRY", "CETES", "GILTS"];
  let sum = 0;
  const held: string[] = [];
  await expect(page.locator(".held li, button.bond").first()).toBeVisible();
  for (const code of rare) {
    const row = page.locator(".held li, button.bond").filter({ hasText: BOND[code] });
    if (!(await row.count())) continue;
    held.push(code);
    sum += Math.round(Number((await row.innerText()).match(/^\$([\d.]+)$/m)![1]) * 100);
  }
  if (!sum) return;
  await fill(page, PAYEE, (sum / 100).toFixed(2), held);
  await confirm(page);
  await done(page);
}

/** Reads an account straight from Stellar, not through the app. */
export async function onStellar(address: string) {
  const r = await fetch("https://horizon-testnet.stellar.org/accounts/" + address);
  if (!r.ok) return null;
  const { balances } = (await r.json()) as { balances: { asset_type: string; asset_code?: string; balance: string }[] };
  return {
    xlm: Number(balances.find((b) => b.asset_type === "native")!.balance),
    usdc: balances.find((b) => b.asset_code === "USDC")?.balance,
  };
}
/** Closes the page of a whole file. A test that failed half way did not give its bonds back yet. */
export async function leave(page: Page) {
  await page.unrouteAll({ behavior: "ignoreErrors" });
  if (await page.evaluate(() => !!localStorage.getItem("snipbond.session")).catch(() => false)) await giveBack(page).catch(() => {});
  await page.close();
}
