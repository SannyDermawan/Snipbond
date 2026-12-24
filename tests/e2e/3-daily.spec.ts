import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { confirm, done, fill, giveBack, goesTo, log, me, notNow, openAccount, PAYEE, picture, review, test } from "./helpers";

test.describe.configure({ mode: "serial" });
let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAccount(page);
});
test.afterAll(() => page.close());

test("saves a contact and pays them again in two clicks", async () => {
  await fill(page, PAYEE, "1", ["TESOURO", "USDY"]);
  await confirm(page);
  await page.getByRole("button", { name: "Save this person" }).click();
  await page.getByLabel("Name").fill("");
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByText("Type a name you will recognise.")).toBeVisible();
  await page.getByLabel("Name").fill("Sam");
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByText("Sam saved")).toBeVisible();
  await picture(page, "app-contacts");

  // Removing someone by mistake can be undone.
  await page.getByRole("button", { name: "Remove Sam" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Pay Sam" })).toBeVisible();

  await page.getByRole("button", { name: "Pay Sam" }).click(); // click one
  await goesTo(page, PAYEE);
  await page.getByLabel("How much do they get?").fill("1");
  await review(page); // click two
  await expect(page.getByRole("dialog")).toContainText("to Sam, on Stellar");
  await page.getByRole("button", { name: "Close" }).click();
});

test("adds more of one bond, and shows its real price history", async () => {
  await page.goto("/app#savings");
  await expect(page.getByRole("heading", { name: "Savings", level: 1 })).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "Brazilian government bonds" }).click();
  const line = page.getByRole("slider", { name: "Price of Brazilian government bonds, 1 month" });
  await expect(line).toHaveAttribute("aria-valuetext", /^\w+ \d+, \$0\.\d{4}$/);
  await page.getByRole("button", { name: "1 year" }).click();
  await expect(page.getByText(/ in 1 year$/)).toBeVisible();
  // The keyboard reads any day too.
  const year = page.getByRole("slider");
  const last = await year.getAttribute("aria-valuetext");
  await year.press("Home");
  await expect(year).not.toHaveAttribute("aria-valuetext", last!);
  await picture(page, "app-savings");
  await page.getByRole("button", { name: "Add more" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Worth how much?").fill("999999");
  await dialog.getByRole("button", { name: "Add test bonds" }).click();
  await expect(dialog.getByText(/You can add between/)).toBeVisible();
  await dialog.getByRole("button", { name: /^Use \$/ }).click();
  await dialog.getByLabel("Worth how much?").fill("3");
  await picture(page, "app-add");
  await dialog.getByRole("button", { name: "Add test bonds" }).click();
  await expect(dialog.getByRole("heading")).toHaveText("Your test bonds are here");
  log("add", { link: await dialog.getByRole("link", { name: "View on Stellar" }).getAttribute("href") });
  await notNow(page);
});

test("savings you want to keep block a payment before anything is signed", async () => {
  await page.goto("/app#settings");
  await picture(page, "app-settings");
  const keep = page.getByLabel("Never spend my last");
  await keep.fill("lots");
  await keep.blur();
  await expect(page.getByText("Type an amount from 0 to 1,000,000.")).toBeVisible();
  await keep.fill("70");
  await keep.blur();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await fill(page, PAYEE, "15");
  await expect(page.getByText("You asked us to always keep $70.00.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Review payment" })).toBeDisabled();
  await picture(page, "error-minimum");
  await page.getByRole("button", { name: "Change that" }).click();
  await keep.fill("");
  await keep.blur();
  await expect(page.getByText(/^Payments that would leave you/)).toHaveCount(0);
});

test("finds things in Activity and exports it", async () => {
  await page.goto("/app#activity");
  const rows = page.locator("[data-days] > li");
  await page.getByLabel("Search activity").fill("nobody");
  await expect(page.getByText("Nothing matches")).toBeVisible();
  await page.getByRole("button", { name: "Show everything" }).click();
  await page.getByLabel("Search activity").fill("sam");
  await expect(rows).toHaveCount(1);
  await page.getByLabel("Search activity").fill("");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Save as CSV" }).click(),
  ]);
  const csv = readFileSync(await file.path(), "utf8").split("\n");
  expect(csv[0]).toBe("Name,Date,Type,USD,Delivered,Asset,Sold,Network,Address,Transaction");
  expect(csv).toHaveLength(4);
  expect(csv.find((l) => l.startsWith('"Sam"'))).toMatch(/"1.00","1.00 USDC","(TESOURO \+ USDY|USDY \+ TESOURO)"/);
});

test("the account menu switches and disconnects without losing the account", async () => {
  await giveBack(page);
  const address = await me(page);
  await page.reload();
  const menu = page.getByRole("button", { name: "Your account" });
  await menu.click();
  await expect(page.getByText(address)).toBeVisible();
  await expect(page.locator("#account").getByRole("link", { name: "View on Stellar" })).toHaveAttribute(
    "href",
    new RegExp(address),
  );
  await picture(page, "app-menu");
  await page.getByRole("button", { name: "Switch wallet" }).click();
  await expect(page.getByRole("button", { name: /Continue with your test account/ })).toBeVisible();
  await picture(page, "app-switch");
  await page.getByRole("button", { name: /Continue with your test account/ }).click();
  await expect(page.locator("[data-total]")).toBeVisible();
  await menu.click();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText("Disconnected")).toBeVisible();
  await page.getByRole("button", { name: /Continue with your test account/ }).click();

  await page.goto("/app#settings");
  await page.getByRole("button", { name: "Save a backup" }).click();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download backup" }).click(),
  ]);
  expect(readFileSync(await file.path(), "utf8")).toContain(address);
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByRole("button", { name: "Create a test account" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("snipbond.accounts"))).toBe("[]");
});
