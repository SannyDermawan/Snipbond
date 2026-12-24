import { expect, type Page, test } from "@playwright/test";
import { confirm, done, fill, giveBack, log, me, newEvm, newStellar, openAccount, PAYEE, picture } from "./helpers";

test.describe.configure({ mode: "serial" });
let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAccount(page);
});
test.afterAll(() => page.close());
test.afterEach(() => page.unrouteAll({ behavior: "ignoreErrors" }));
const blocked = () => expect(page.getByRole("button", { name: "Review payment" })).toBeDisabled();

test("refuses addresses that cannot be paid", async () => {
  await fill(page, "GABC123", "1");
  await expect(page.getByText("This is not a valid wallet address.")).toBeVisible();
  await blocked();
  await picture(page, "error-address");
  await fill(page, await me(page), "1");
  await expect(page.getByText("This is your own address.")).toBeVisible();
  await blocked();
  const fresh = newStellar().publicKey();
  await fill(page, fresh, "1");
  await expect(page.getByText("This Stellar account is not open yet.")).toBeVisible();
  await blocked();
  await fetch("https://friendbot.stellar.org?addr=" + fresh);
  await fill(page, PAYEE, "1");
  await fill(page, fresh, "1");
  await expect(page.getByText("They cannot receive USDC yet.")).toBeVisible();
  await blocked();
  await picture(page, "error-no-usdc");
});

test("refuses amounts that cannot be paid", async () => {
  await fill(page, PAYEE, "5000");
  await expect(page.getByText("This is more than you have in savings.")).toBeVisible();
  await blocked();
  await fill(page, PAYEE, "1", ["CETES"]);
  await expect(page.getByText("Not enough in the bonds you chose.")).toBeVisible();
  await picture(page, "error-not-enough");
  await fill(page, PAYEE, "1.234");
  await expect(page.getByText("Enter a valid amount.")).toBeVisible();
  await page.reload();
  await fill(page, newEvm(), "0.5");
  await page.getByRole("group", { name: "Network" }).getByRole("button", { name: "Base" }).click();
  await expect(page.getByText("The minimum for Base is $1.00.")).toBeVisible();
  await blocked();
});

test("a price past the limit cancels everything", async () => {
  // Show the app a price 10% better than the real one. The network then refuses the sale.
  await page.route(/\/offers\?/, async (route) => {
    const reply = await route.fetch();
    const body = await reply.json();
    for (const o of body._embedded.records)
      if (o.buying.asset_code === "TESOURO") o.price_r = { n: o.price_r.n * 9, d: o.price_r.d * 10 };
    await route.fulfill({ response: reply, json: body });
  });
  await page.reload();
  await fill(page, PAYEE, "4", ["TESOURO", "GILTS"]);
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.getByRole("button", { name: "Confirm and pay" }).click();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("The price moved");
  await expect(page.getByRole("dialog")).toContainText("TESOURO went past your price limit, so nothing was sold.");
  await picture(page, "error-price");
  await page.getByRole("button", { name: "Pay without TESOURO" }).click();
  await expect(page.getByText("$4.00 from")).toHaveCount(0);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.goto("/app#activity");
  await page.reload();
  await expect(page.getByRole("row")).toHaveCount(2); // the heading and the added bonds: nothing was sold
});

test("says so when the connection drops", async () => {
  await fill(page, PAYEE, "1", ["USDY"]);
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Confirm and pay" }).click();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("Connection problem", { timeout: 60_000 });
  await picture(page, "error-connection");
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Review again" }).click();
});

test("a payment cut off after the sale can be continued later", async () => {
  const to = newEvm();
  await page.reload();
  await fill(page, to, "1", ["USDY"]);
  await page.getByRole("group", { name: "Network" }).getByRole("button", { name: "Base" }).click();
  await page.route(/soroban-testnet/, (r) => r.abort());
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.getByRole("button", { name: "Confirm and pay" }).click();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("The transfer did not start", {
    timeout: 90_000,
  });
  await picture(page, "error-half-way");
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.goto("/");
  await page.goto("/app");
  await expect(page.getByText("$1.00 for Base has not left yet")).toBeVisible();
  await picture(page, "app-continue");
  await page.getByRole("button", { name: "Continue sending" }).click();
  await page.getByRole("button", { name: "Send now" }).click();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("Payment sent", { timeout: 120_000 });
  const href = await page.getByRole("link", { name: "View receipt" }).getAttribute("href");
  log("continued", { to, hash: href!.split("/").pop() });
  await done(page);
  await expect(page.getByText("has not left yet")).toHaveCount(0);
});

test("says so when Circle is late or silent", async () => {
  await page.route(/iris-api-sandbox.*\/fees\//, (r) => r.fulfill({ status: 500, body: "{}" }));
  await fill(page, newEvm(), "1", ["USDY"]);
  await page.getByRole("group", { name: "Network" }).getByRole("button", { name: "Avalanche" }).click();
  await expect(page.getByText("Circle did not tell us the fee.")).toBeVisible();
  await blocked();
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.route(/iris-api-sandbox.*\/messages\//, (r) => r.fulfill({ status: 404, body: "{}" }));
  await expect(page.getByRole("button", { name: "Review payment" })).toBeEnabled({ timeout: 40_000 });
  await confirm(page, "Payment on its way");
  await picture(page, "error-circle-late");
  await done(page);
});

test("out of stock and used up for today", async ({ browser }) => {
  const other = await browser.newPage();
  for (const [status, code, message, name] of [
    [503, "stock", "The test market is out of test bonds right now.", "error-stock"],
    [429, "limit", "You have used all your free test bonds for today.", "error-limit"],
  ] as const) {
    await other.route("**/api/account", (r) => r.fulfill({ status, json: { error: { code, message } } }));
    await other.goto("/app");
    await other.reload();
    await other.getByRole("button", { name: "Create a test account" }).click();
    await expect(other.getByText(message)).toBeVisible();
    await picture(other, name);
    await other.unrouteAll();
  }
  await other.close();
  await giveBack(page);
});

test("a wrong receipt address says so", async () => {
  await page.goto("/r/" + "0".repeat(64));
  await expect(page.getByText(/There is no Snipbond payment/)).toBeVisible();
  await picture(page, "error-receipt");
});
