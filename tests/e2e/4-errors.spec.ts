import { expect, type Page } from "@playwright/test";
import {
  confirm,
  done,
  fill,
  giveBack,
  heading,
  leave,
  log,
  me,
  newEvm,
  newStellar,
  next,
  openAccount,
  PAYEE,
  picture,
  review,
  test,
} from "./helpers";

test.describe.configure({ mode: "serial" });
let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAccount(page);
});
test.afterAll(() => leave(page));
test.afterEach(() => page.unrouteAll({ behavior: "ignoreErrors" }));
const blocked = () => expect(next(page)).toBeDisabled();

const press = (name: string | RegExp) => page.getByRole("button", { name }).click();
const amount = () => page.getByLabel("How much?");
const to = () => page.getByLabel("Who are you paying?");

test("every wrong address comes with a way forward", async () => {
  await fill(page, "GABC123", "1");
  await expect(page.getByText("That is not a complete wallet address.")).toBeVisible();
  await blocked();
  await picture(page, "error-address");
  await press("Clear it");
  await expect(to()).toHaveValue("");
  await to().fill(await me(page));
  await expect(page.getByText("This is your own address.")).toBeVisible();
  await blocked();
  await press("Use our test wallet");
  await expect(next(page)).toBeEnabled();
});

test("every wrong amount comes with a button that fixes it", async () => {
  const ready = () => expect(next(page)).toBeEnabled();
  await fill(page, PAYEE, "5000");
  await expect(page.getByText(/to pay with\./)).toBeVisible();
  await blocked();
  await press(/^Pay \$/);
  await ready();
  await fill(page, PAYEE, "11", ["CETES"]);
  await expect(page.getByText(/which is not enough/)).toBeVisible();
  await picture(page, "error-not-enough");
  await press("Use all my bonds");
  await ready();
  await amount().fill("1.234");
  await amount().blur();
  await expect(page.getByText("Type an amount in dollars and cents")).toBeVisible();

  await fill(page, newEvm(), "0.5");
  await page.getByRole("group", { name: "Network" }).getByRole("button", { name: "Base" }).click();
  await expect(page.getByText("Payments to Base start at $1.00.")).toBeVisible();
  await press("Make it $1.00");
  await ready();

  // Too little to open a wallet that was never used.
  await fill(page, newStellar().publicKey(), "0.05");
  await expect(page.getByText(/Its first deposit has to be at least 1 XLM/)).toBeVisible();
  await blocked();
  await picture(page, "error-too-small-to-open");
  await press(/^Make it \$0\./);
  await ready();
});

test("a lost lookup can be tried again", async () => {
  const fresh = newStellar().publicKey();
  await page.route(new RegExp("/accounts/" + fresh), (r) => r.abort());
  await fill(page, fresh, "1");
  await expect(page.getByText("We could not look up this address.")).toBeVisible();
  await blocked();
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await press("Try again");
  await expect(page.getByText(/This wallet is new on Stellar/)).toBeVisible();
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
  // More than the UK bonds hold, so the Brazilian ones pay the rest.
  await fill(page, PAYEE, "3", ["TESOURO", "GILTS"]);
  await review(page);
  await page.getByRole("button", { name: /^Pay \$/ }).click();
  await expect(heading(page)).toHaveText("The price moved");
  await expect(page.getByRole("dialog")).toContainText("Brazilian government bonds went past your price limit");
  await picture(page, "error-price");
  // Stellar kept a record of the refusal: the transaction is there, marked as failed.
  const sent = `https://horizon-testnet.stellar.org/accounts/${await me(page)}/transactions`;
  const [last] = (await (await fetch(sent + "?include_failed=true&order=desc&limit=1")).json())._embedded.records;
  expect(last.successful).toBe(false);
  log("refused", { hash: last.hash });
  await page.getByRole("button", { name: "Pay without Brazilian government bonds" }).click();
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.goto("/app#activity");
  await page.reload();
  await expect(page.locator("[data-days] > li")).toHaveCount(1); // only the added bonds: nothing was sold
});

test("says so when the connection drops", async () => {
  await fill(page, PAYEE, "1", ["USDY"]);
  await next(page).click();
  await page.context().setOffline(true);
  await page.getByRole("button", { name: /^Pay \$/ }).click();
  await expect(heading(page)).toHaveText("Connection problem", { timeout: 60_000 });
  await picture(page, "error-connection");
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Review again" }).click();
});

test("a payment cut off after the sale can be continued later", async () => {
  const them = newEvm();
  await page.reload();
  await fill(page, them, "1", ["USDY"]);
  await page.getByRole("group", { name: "Network" }).getByRole("button", { name: "Base" }).click();
  await page.route(/soroban-testnet/, (r) => r.abort());
  await review(page);
  await page.getByRole("button", { name: /^Pay \$/ }).click();
  await expect(heading(page)).toHaveText("The transfer did not start", {
    timeout: 90_000,
  });
  await picture(page, "error-half-way");
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.goto("/");
  await page.goto("/app");
  await expect(page.getByText("Your $1.00 payment to Base stopped half way.")).toBeVisible();
  await picture(page, "app-continue");
  await page.getByRole("button", { name: "Continue sending" }).click();
  await page.getByRole("button", { name: "Send now" }).click();
  await expect(heading(page)).toHaveText("Payment sent", { timeout: 120_000 });
  const href = await page.getByRole("link", { name: "View on Stellar" }).getAttribute("href");
  log("continued", { to: them, hash: href!.split("/").pop() });
  await done(page);
  await expect(page.getByText("stopped half way")).toHaveCount(0);
});

const toBase = async (bond = "USDY") => {
  const them = newEvm();
  await fill(page, them, "1", [bond]);
  await page.getByRole("group", { name: "Network" }).getByRole("button", { name: "Base" }).click();
  await review(page);
  return them;
};
/** How many times this account handed dollars to Circle. */
const transfers = async () => {
  const r = await page.request.get(
    `https://horizon-testnet.stellar.org/accounts/${await me(page)}/operations?order=desc&limit=100`,
  );
  const rows = (await r.json())._embedded.records as { type: string; transaction_successful: boolean }[];
  return rows.filter((o) => o.type === "invoke_host_function" && o.transaction_successful).length;
};

test("a payment that is still being sent is never called stopped", async () => {
  // Paid from Home, which stays behind the window while the money moves.
  await page.goto("/app#home");
  await page.locator(".band").getByLabel("Who are you paying?").fill(newEvm());
  await page.getByRole("group", { name: "Network" }).getByRole("button", { name: "Base" }).click();
  await amount().fill("1");
  await review(page);
  // Slow down the moment between the sale and the transfer, and reload the balances all the time.
  await page.route(/soroban-testnet/, async (r) => {
    await new Promise((ok) => setTimeout(ok, 2500));
    await r.continue();
  });
  await page.evaluate(() => {
    const w = window as unknown as { seen: string[]; saved: number };
    w.seen = [];
    w.saved = 0;
    setInterval(() => {
      window.dispatchEvent(new Event("online"));
      if (localStorage.getItem("snipbond.pending")?.includes("sale")) w.saved++;
    }, 700);
    new MutationObserver(() =>
      document.querySelectorAll(".notice").forEach((n) => w.seen.push((n as HTMLElement).innerText)),
    ).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole("button", { name: /^Pay \$/ }).click();
  await expect(heading(page)).toHaveText("Payment sent", { timeout: 120_000 });
  const { seen, saved } = await page.evaluate(() => {
    const w = window as unknown as { seen: string[]; saved: number };
    return { seen: w.seen, saved: w.saved };
  });
  expect(saved).toBeGreaterThan(3); // it was saved, so closing the page then would have lost nothing
  expect(seen).toEqual([]);
  await done(page);
  await expect(page.locator(".notice")).toHaveCount(0);
});

// Ondo dollars are sold first and sent second. US bonds are sold and sent in one transaction.
for (const [bond, all] of [
  ["USDY", 2],
  ["USTRY", 1],
] as const)
  test(`a lost answer never sends the dollars twice, ${bond}`, async () => {
    const before = await transfers();
    await toBase(bond);
    let posts = 0;
    let last = "";
    // The transfer reaches the network, but nothing about it comes back.
    await page.route(/horizon-testnet[^?]*\/transactions/, async (r) => {
      if (r.request().method() === "GET") return posts >= all ? r.abort() : r.continue();
      const body = r.request().postData()!;
      if (body !== last) posts++;
      last = body;
      if (posts < all) return r.continue();
      await r.fetch().catch(() => null);
      await r.abort();
    });
    await page.getByRole("button", { name: /^Pay \$/ }).click();
    await expect(heading(page)).toHaveText("We lost the connection", { timeout: 120_000 });
    await picture(page, "error-lost-answer");
    await page.getByRole("button", { name: "Continue sending" }).click();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.getByRole("button", { name: /Check and continue|Try again/ }).click();
    await expect(heading(page)).toHaveText("Payment sent", { timeout: 120_000 });
    await done(page);
    expect(posts).toBe(all);
    expect(await transfers()).toBe(before + 1);
    await page.reload();
    await expect(page.locator("[data-total]")).toBeVisible();
    await expect(page.locator(".notice")).toHaveCount(0);
  });

test("says so when Circle is late or silent", async () => {
  await page.route(/iris-api-sandbox.*\/fees\//, (r) => r.fulfill({ status: 500, body: "{}" }));
  await fill(page, newEvm(), "1", ["USDY"]);
  await page.getByRole("group", { name: "Network" }).getByRole("button", { name: "Avalanche" }).click();
  await expect(page.getByText(/did not tell us its fee/)).toBeVisible();
  await blocked();
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.route(/iris-api-sandbox.*\/messages\//, (r) => r.fulfill({ status: 404, body: "{}" }));
  await press("Ask again");
  await expect(next(page)).toBeEnabled({ timeout: 40_000 });
  await confirm(page, "On its way");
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
    await expect(other.getByRole("button", { name: "Try again" })).toBeVisible();
    await picture(other, name);
    await other.unrouteAll();
  }
  await other.close();
  await giveBack(page);
});

test("a wrong receipt address says so", async () => {
  await page.goto("/r/" + "0".repeat(64));
  await expect(page.getByText(/There is no Snipbond payment/)).toBeVisible();
  await expect(page.getByRole("link", { name: "See your payments" })).toBeVisible();
  await picture(page, "error-receipt");
});
