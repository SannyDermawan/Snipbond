import { expect, type Page } from "@playwright/test";
import { BOND, done, fill, giveBack, leave, log, newEvm, newSolana, next, openAccount, pay, PAYEE, picture, review, test } from "./helpers";

test.describe.configure({ mode: "serial" });
let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAccount(page);
});
test.afterAll(() => leave(page));

// Official USTRY and CETES test tokens are scarce, so those payments are a few cents.
for (const [bond, amount] of [
  ["USTRY", "0.10"],
  ["CETES", "0.01"],
  ["TESOURO", "1"],
  ["GILTS", "0.30"],
  ["USDY", "1"],
])
  test(`pays from ${bond} alone`, async () => {
    await fill(page, PAYEE, amount, [bond]);
    await review(page);
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Check mainnet price" }).click();
    // The UK token is on mainnet, but nobody really trades it. The app says so and shows no price.
    if (bond === "GILTS") await expect(dialog.locator(".mainnet")).not.toContainText("go through");
    await expect(dialog.getByText(bond === "GILTS" ? "UK government bonds have no market on mainnet yet." : /^It would go through/)).toBeVisible();
    log("mainnet", { bond, says: (await dialog.locator(".mainnet").innerText()).split("\n").slice(1, 4) });
    if (bond === "GILTS") await picture(page, "app-mainnet-uk");
    const paid = await pay(page);
    await expect(page.getByRole("dialog")).toContainText(BOND[bond]);
    log("stellar", { bond, amount, ...paid });
    await done(page);
  });

// The first three come from US and Brazilian bonds, which are sold and sent in one transaction. The others take two.
for (const [network, to, bond] of [
  ["Solana", newSolana(), "USTRY"],
  ["Base", newEvm(), "USTRY"],
  ["Arbitrum", newEvm(), "TESOURO"],
  ["Ethereum", newEvm(), "USDY"],
  ["Polygon", newEvm(), "USDY"],
  ["Avalanche", newEvm(), "USDY"],
])
  test(`pays someone on ${network}`, async () => {
    await fill(page, to, "1", [bond]);
    if (network !== "Solana") {
      await expect(page.getByText("This address works on several networks")).toBeVisible();
      await page.getByRole("group", { name: "Network" }).getByRole("button", { name: network }).click();
    }
    await expect(next(page)).toBeEnabled();
    const fee = await page.locator("#sm b").textContent();
    if (network === "Base") await picture(page, "app-pay-base");
    await review(page);
    if (network === "Base") {
      // The same payment, priced against the real buyers on mainnet, and kept apart from this one.
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: "Check mainnet price" }).click();
      await expect(dialog.getByText(/^It would go through, and lose (under )?0\.\d+% to the price\.$/)).toBeVisible();
      await expect(dialog.getByText(/No money was sent, and your payment stays on testnet/)).toBeVisible();
      await dialog.locator(".mainnet").scrollIntoViewIfNeeded();
      await picture(page, "app-mainnet");
    }
    const paid = await pay(page);
    const calls = await (await fetch(`https://horizon-testnet.stellar.org/transactions/${paid.hash}/operations`)).json();
    const sold = calls._embedded.records[0].asset_balance_changes.some((c: { asset_code?: string }) => c.asset_code === bond);
    expect(sold).toBe(bond !== "USDY");
    await expect(page.getByRole("dialog")).toContainText("received 1.00 USDC on " + network);
    // Straight to the other network's own record, without a detour.
    const there = await page.getByRole("link", { name: "View on " + network }).getAttribute("href");
    if (network === "Solana") await picture(page, "app-sent-solana");
    log("remote", { network, to, fee, there, ...paid });
    await done(page);
  });

test("every payment is in Activity with its status", async () => {
  await page.goto("/app#activity");
  const rows = page.locator("[data-days] > li");
  await expect(rows).toHaveCount(12);
  await expect(page.getByText("On its way")).toHaveCount(0);
  await picture(page, "app-activity");
  await rows.filter({ hasText: "Solana" }).getByRole("button").click();
  await expect(page.getByText("Completed")).toBeVisible();
  await expect(page.getByRole("link", { name: "View on Solana" })).toBeVisible();
  await picture(page, "app-activity-solana");
  await page.keyboard.press("Escape");
  await giveBack(page);
});
