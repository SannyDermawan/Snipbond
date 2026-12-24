import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { confirm, done, fill, giveBack, log, openAccount, PAYEE, picture, review } from "./helpers";

test.describe.configure({ mode: "serial" });
let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAccount(page);
});
test.afterAll(() => page.close());

test("saves a contact and pays them again in two clicks", async () => {
  await fill(page, PAYEE, "1", ["TESOURO", "USDY"]);
  await expect(page.getByText("$1.00 from 2 bonds")).toBeVisible();
  await confirm(page);
  await page.getByRole("button", { name: "Save contact" }).click();
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByText("Add a name.")).toBeVisible();
  await page.getByLabel("Name").fill("Sam");
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByText("Sam saved")).toBeVisible();
  await picture(page, "app-contacts");

  await page.getByRole("link", { name: "Home" }).click();
  await page.getByRole("button", { name: "Sam Stellar" }).click(); // click one
  await expect(page.getByLabel("To", { exact: true })).toHaveValue(PAYEE);
  await page.locator("#am").fill("1");
  await review(page); // click two
  await expect(page.getByRole("dialog")).toContainText("to Sam on Stellar");
  await page.getByRole("button", { name: "Close" }).click();
});

test("adds free test bonds", async () => {
  await page.goto("/app#savings");
  await picture(page, "app-savings");
  await page.goto("/app#home");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.locator("#aa").fill("999999");
  await page.getByRole("button", { name: "Add test bonds" }).click();
  await expect(page.getByText(/Enter between/)).toBeVisible();
  await page.locator("#aa").fill("3");
  await picture(page, "app-add");
  await page.getByRole("button", { name: "Add test bonds" }).click();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("Added");
  const link = await page.getByRole("link", { name: "View on Stellar" }).getAttribute("href");
  log("add", { link });
  await done(page);
});

test("the optional minimum blocks a payment before anything is signed", async () => {
  await page.goto("/app#settings");
  await picture(page, "app-settings");
  await page.getByLabel("Always keep (optional)").fill("70");
  await page.getByLabel("Always keep (optional)").blur();
  await expect(page.getByText("Saved")).toBeVisible();
  await page.getByLabel("Price limit (%)").fill("9");
  await page.getByLabel("Price limit (%)").blur();
  await expect(page.getByText("Use a number from 0.1 to 5")).toBeVisible();
  await expect(page.getByLabel("Price limit (%)")).toHaveValue("0.5");
  await fill(page, PAYEE, "15");
  await expect(page.getByText("This would go below the $70.00 you always keep.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Review payment" })).toBeDisabled();
  await picture(page, "error-minimum");
  await page.goto("/app#settings");
  await page.getByLabel("Always keep (optional)").fill("0");
  await page.getByLabel("Always keep (optional)").blur();
});

test("filters Activity and exports it", async () => {
  await page.goto("/app#activity");
  await page.getByLabel("Search activity").fill("nobody");
  await expect(page.getByText("No matching activity.")).toBeVisible();
  await page.getByLabel("Search activity").fill("sam");
  await expect(page.getByRole("row")).toHaveCount(2);
  await page.getByLabel("Search activity").fill("");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export CSV" }).click(),
  ]);
  const csv = readFileSync(await file.path(), "utf8").split("\n");
  expect(csv[0]).toBe("Name,Date,Type,USD,Asset,Sold,Network,Address,Transaction");
  expect(csv).toHaveLength(4);
  expect(csv.find((l) => l.startsWith('"Sam"'))).toMatch(/"1.00","(TESOURO \+ USDY|USDY \+ TESOURO)"/);
});

test("reloading keeps the account, disconnecting removes it", async () => {
  await giveBack(page);
  await page.reload();
  await expect(page.getByText("Total savings")).toBeVisible();
  await page.goto("/app#settings");
  await page.getByRole("button", { name: "Disconnect" }).click();
  await page.getByRole("button", { name: "Delete test account" }).click();
  await expect(page.getByText("Connect to start paying")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("snipbond.session"))).toBeNull();
});
