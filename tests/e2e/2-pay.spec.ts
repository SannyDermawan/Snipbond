import { expect, type Page } from "@playwright/test";
import { BOND, confirm, done, fill, giveBack, leave, log, newEvm, newSolana, openAccount, PAYEE, picture, test } from "./helpers";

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
  ["GILTS", "1"],
  ["USDY", "1"],
])
  test(`pays from ${bond} alone`, async () => {
    await fill(page, PAYEE, amount, [bond]);
    const paid = await confirm(page);
    await expect(page.getByRole("dialog")).toContainText(BOND[bond]);
    log("stellar", { bond, amount, ...paid });
    await done(page);
  });

for (const [network, to] of [
  ["Solana", newSolana()],
  ["Base", newEvm()],
  ["Arbitrum", newEvm()],
  ["Ethereum", newEvm()],
  ["Polygon", newEvm()],
  ["Avalanche", newEvm()],
])
  test(`pays someone on ${network}`, async () => {
    await fill(page, to, "1");
    if (network !== "Solana") {
      await expect(page.getByText("This address works on several networks")).toBeVisible();
      await page.getByRole("group", { name: "Network" }).getByRole("button", { name: network }).click();
    }
    await expect(page.getByRole("button", { name: "Review payment" })).toBeEnabled();
    const fee = await page.locator("#sm > div", { hasText: "Fee" }).locator("dd").textContent();
    if (network === "Base") await picture(page, "app-pay-base");
    const paid = await confirm(page);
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
