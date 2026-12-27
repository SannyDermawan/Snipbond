import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { confirm, done, fill, giveBack, goesTo, leave, log, me, muxed, newEvm, next, notNow, openAccount, pay, PAYEE, picture, review, test } from "./helpers";

test.describe.configure({ mode: "serial" });
let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAccount(page);
});
test.afterAll(() => leave(page));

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
  await page.getByRole("button", { name: "Edit Sam" }).click();
  await page.getByRole("button", { name: "Remove contact" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Pay Sam" })).toBeVisible();

  await page.getByRole("button", { name: "Pay Sam" }).click(); // click one
  await goesTo(page, PAYEE);
  await page.getByLabel("How much?").fill("1");
  await review(page); // click two
  await expect(page.getByRole("dialog")).toContainText("Pay Sam?");
  await page.getByRole("button", { name: "Close" }).click();
});

test("pays an address that starts with M, and remembers all of it", async () => {
  const { to, inactive } = muxed();
  await fill(page, inactive, "1", ["TESOURO", "USDY"]);
  await expect(page.getByText("is not active yet")).toBeVisible();
  await page.getByRole("button", { name: "Clear it" }).click();
  await fill(page, to, "1", ["TESOURO", "USDY"]);
  await goesTo(page, to);
  await expect(page.getByText("so it needs no memo")).toBeVisible();
  await expect(page.getByRole("button", { name: /Add the memo/ })).toHaveCount(0);
  await picture(page, "app-muxed");
  await review(page);
  await expect(page.getByRole("dialog")).toContainText(to);
  const { hash } = await pay(page);
  log("muxed", { hash });
  await done(page);
  const op = await (await fetch(`https://horizon-testnet.stellar.org/transactions/${hash}/operations`)).json();
  for (const r of op._embedded.records) expect(r).toMatchObject({ to: PAYEE, to_muxed: to, to_muxed_id: "12345" });
  await page.goto("/r/" + hash);
  await expect(page.getByText(to)).toBeVisible();
  await page.goto("/app#home");
});

test("one person on several networks", async () => {
  // Saved by an older version of the app, with room for one network.
  const jo = newEvm();
  await page.evaluate(
    (address) => localStorage.setItem("snipbond.contacts", JSON.stringify([{ name: "Jo", address, network: "Base" }])),
    jo,
  );
  await page.reload();
  await page.goto("/app#contacts");
  await expect(page.getByText(", on Base", { exact: false })).toBeVisible();
  const net = (n: string) => page.getByRole("group", { name: "Network", exact: true }).getByRole("button", { name: n });
  await page.getByRole("button", { name: "Pay Jo" }).click();
  await goesTo(page, jo);
  await expect(net("Base")).toHaveAttribute("aria-pressed", "true");

  // Another network keeps the name, says it is not saved, and saves it with one press.
  await net("Arbitrum").click();
  await expect(page.locator(".person")).toContainText("Jo");
  await expect(page.getByText("You have not saved Arbitrum for Jo.")).toBeVisible();
  await picture(page, "contact-not-saved");
  await page.getByRole("button", { name: "Save Arbitrum" }).click();
  await expect(page.getByText("You have not saved Arbitrum")).toHaveCount(0);
  await expect(net("Arbitrum, saved")).toBeVisible();
  await expect(net("Polygon, saved")).toHaveCount(0);

  // Editing adds and removes networks, and needs at least one.
  await page.goto("/app#contacts");
  await expect(page.getByText("on Base and Arbitrum")).toBeVisible();
  await page.getByRole("button", { name: "Edit Jo" }).click();
  const box = (n: string) => page.getByRole("dialog").getByRole("checkbox", { name: n });
  await box("Base").click();
  await box("Arbitrum").click();
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByText("Choose at least one network they use.")).toBeVisible();
  await box("Polygon").click();
  await box("Base").click();
  await picture(page, "contact-edit");
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByText("on Base and Polygon")).toBeVisible();

  // The same address again updates the contact.
  await page.getByRole("button", { name: "Add a contact" }).click();
  await page.getByLabel("Wallet address").fill("0x" + jo.slice(2).toUpperCase());
  await expect(page.getByText("Already saved as Jo.")).toBeVisible();
  await expect(box("Polygon")).toBeChecked();
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByRole("button", { name: "Pay Jo" })).toHaveCount(1);
  await picture(page, "contact-list");

  // The name follows the payment everywhere, and the next one starts where the last one went.
  await fill(page, jo, "1", ["USDY"]);
  await net("Ethereum").click();
  await review(page);
  await expect(page.getByRole("dialog")).toContainText(/Pay Jo\?.*Goes to\s*Ethereum/s);
  await page.getByRole("button", { name: "Close" }).click();
  await net("Polygon").click();
  await confirm(page);
  await expect(page.getByRole("dialog")).toContainText("Jo received 1.00 USDC on Polygon");
  await expect(page.getByRole("button", { name: "Save this person" })).toHaveCount(0);
  await done(page);
  await expect(page.locator(".latest, main").first()).toContainText("Jo");
  await page.goto("/app#contacts");
  await page.getByRole("button", { name: "Pay Jo" }).click();
  await expect(net("Polygon")).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(
    (address) => localStorage.setItem("snipbond.contacts", JSON.stringify([{ name: "Sam", address }])),
    PAYEE,
  );
  await page.reload();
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
  // Once a day for each account. The window says so before anything is chosen.
  await page.getByRole("button", { name: "Add more" }).click();
  await expect(dialog).toContainText("You can add more tomorrow.");
  await expect(dialog.getByRole("button", { name: "Add test bonds" })).toBeDisabled();
  await picture(page, "app-add-used");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("savings you want to keep block a payment before anything is signed", async () => {
  await page.goto("/app#settings");
  await picture(page, "app-settings");
  const keep = page.getByLabel("Never spend my last");
  await keep.fill("lots");
  await keep.blur();
  await expect(page.getByText("Type an amount from 0 to 1,000,000.")).toBeVisible();
  await keep.fill("30");
  await keep.blur();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await fill(page, PAYEE, "15");
  await expect(page.getByText("You asked us to always keep $30.00.")).toBeVisible();
  await expect(next(page)).toBeDisabled();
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
  expect(csv).toHaveLength(6);
  expect(csv.find((l) => l.startsWith('"Sam"'))).toMatch(/"1.00","1.00 USDC","USDY"/);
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
