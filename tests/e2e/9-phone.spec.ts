import { expect, type Page } from "@playwright/test";
import { createAccount, addMix, done, fill, giveBack, goesTo, heading, newStellar, notNow, pay, PAYEE, picture, review, test } from "./helpers";

/** The app the way a phone shows it: touch, a phone's width, and our own large keys. */
test.describe.configure({ mode: "serial" });
let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({
    viewport: { width: 412, height: 860 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    // What a phone asks for in the dark must not matter: light is where everyone starts.
    colorScheme: "dark",
  });
});
test.afterAll(() => page.close());

/** Both looks of the same screen. */
async function both(name: string) {
  await page.waitForTimeout(450);
  await picture(page, "phone-light-" + name);
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await page.waitForTimeout(80);
  await picture(page, "phone-dark-" + name);
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
}
const look = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const LIGHT = "rgb(233, 238, 248)";
const DARK = "rgb(10, 16, 34)";
const keys = () => page.getByRole("group", { name: "Number keys" });
const press = async (...names: string[]) => {
  for (const n of names) await keys().getByRole("button", { name: n, exact: true }).tap();
};
const evenly = () => page.getByRole("checkbox", { name: "Split evenly" });

test("the first visit is one group in the middle, on short and tall phones", async () => {
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Create a test account" })).toBeVisible();
  expect(await look()).toBe(LIGHT);
  for (const [width, height] of [
    [360, 640],
    [412, 860],
    [393, 760],
  ]) {
    await page.setViewportSize({ width, height });
    const gap = await page.evaluate(() => {
      const main = document.querySelector("main")!.getBoundingClientRect();
      const first = document.querySelector(".bare-cards")!.getBoundingClientRect();
      const last = document.querySelector(".doors")!.getBoundingClientRect();
      return { above: first.top - main.top, below: main.bottom - last.bottom, over: document.documentElement.scrollHeight - innerHeight };
    });
    expect.soft(Math.abs(gap.above - gap.below), JSON.stringify({ height, gap })).toBeLessThan(40);
    expect.soft(gap.over, `${height}`).toBeLessThanOrEqual(0);
    if (height === 640) await picture(page, "phone-light-start-short");
  }
  await page.setViewportSize({ width: 412, height: 860 });
  await both("start");
});

test("the large keys type the amount", async () => {
  await createAccount(page);
  await both("empty");
  await addMix(page);
  await notNow(page);
  await expect(page.locator("a.moved")).toBeVisible({ timeout: 20_000 });
  await both("home");
  await page.getByRole("main").getByRole("link", { name: "Pay someone" }).tap();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pay");
  await page.waitForTimeout(400);
  await picture(page, "phone-light-pay-start");
  await page.getByRole("button", { name: /Use our test wallet/ }).tap();
  await goesTo(page, PAYEE);
  const am = page.getByLabel("How much do they get?");
  await expect(am).toHaveAttribute("inputmode", "none");
  await am.tap();
  await expect(keys()).toBeVisible();
  await press("1", "2", "Point", "5", "0", "9");
  await expect(am).toHaveValue("12.50");
  await press("Delete", "Delete", "Delete", "Delete", "Delete");
  await press("5");
  await expect(am).toHaveValue("5");
  // The amount stays in view above the keys.
  await page.waitForTimeout(500);
  const [field, pad] = [await am.boundingBox(), await keys().boundingBox()];
  expect(field!.y).toBeGreaterThanOrEqual(0);
  expect(field!.y + field!.height).toBeLessThan(pad!.y);
  await both("keys");
  await press("Done");
  await expect(keys()).toHaveCount(0);
  await expect(am).toHaveValue("5.00");
  await page.evaluate(() => scrollTo(0, 0));
  await both("pay");
});

test("bonds can be split evenly, or each pays its own amount", async () => {
  await expect(evenly()).toBeChecked();
  const colour = () => evenly().evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
  const on = await colour();
  expect(on[1]).toBe("rgba(0, 0, 0, 0)");
  await evenly().tap();
  await expect(evenly()).not.toBeChecked();
  expect((await colour())[0]).not.toBe(on[0]);
  await expect(page.getByText("All $5.00 is covered")).toBeVisible();

  const brazil = page.getByLabel("Dollars from Brazilian government bonds");
  const uk = page.getByLabel("Dollars from UK government bonds");
  await brazil.tap();
  await press("3", "Done");
  await expect(brazil).toHaveValue("3.00");
  await expect(page.getByText(/too much\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Review payment" })).toBeDisabled();
  await page.getByRole("button", { name: "Take it off" }).tap();
  await expect(page.getByText("All $5.00 is covered")).toBeVisible();
  await uk.tap();
  await press("Delete", "Done");
  await expect(page.getByText(/still to cover\./)).toBeVisible();
  await page.getByRole("button", { name: "Add the rest" }).tap();
  await expect(page.getByText("All $5.00 is covered")).toBeVisible();
  await both("own");

  // A new amount keeps being covered.
  await page.getByRole("group", { name: "Common amounts" }).getByRole("button", { name: "$1", exact: true }).tap();
  await expect(page.getByText("All $1.00 is covered")).toBeVisible();

  // Nothing ticked is said plainly, with a way out.
  for (const box of await page.getByRole("group", { name: "Paid from" }).getByRole("list").getByRole("checkbox").all())
    if (await box.isChecked()) await box.tap();
  await expect(page.getByText("Pick at least one to pay from.")).toBeVisible();
  await page.getByRole("button", { name: "Use all my bonds" }).tap();
  await expect(evenly()).toBeChecked();
});

test("a payment with its own amounts goes through", async () => {
  await evenly().tap();
  await review(page);
  await expect(heading(page)).toHaveText("Check and pay");
  await both("review");
  await pay(page);
  await both("sent");
  await page.getByText("See what was sold").tap();
  await expect(page.getByRole("dialog")).toContainText("You paid");
  await done(page);
});

test("the dark look is a choice that stays", async () => {
  await page.goto("/app#home");
  await page.getByRole("button", { name: "Your account" }).tap();
  await both("menu");
  await page.locator("#account").getByRole("button", { name: "Dark" }).tap();
  expect(await look()).toBe(DARK);
  await page.reload();
  expect(await look()).toBe(DARK);
  await page.goto("/app#settings");
  await page.getByRole("main").getByRole("button", { name: "Light" }).tap();
  expect(await look()).toBe(LIGHT);
  await both("settings");
});

test("the other screens, in both looks", async () => {
  await page.goto("/app#savings");
  await expect(page.getByRole("slider")).toBeVisible({ timeout: 20_000 });
  await both("savings");
  await page.getByRole("group", { name: "Which bonds" }).getByRole("button", { name: "Brazil" }).tap();
  await page.getByRole("button", { name: "1 year" }).tap();
  const box = (await page.getByRole("slider").boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + 60);
  await expect(page.locator(".tip")).toBeVisible();
  await both("savings-one");
  await page.getByRole("group", { name: "Which bonds" }).getByRole("button", { name: "UK" }).tap();
  await expect(page.getByText("No price history yet")).toBeVisible();
  await both("savings-none");
  await page.goto("/app#activity");
  await both("activity");
  await page.goto("/app#contacts");
  await both("contacts");
  await fill(page, newStellar().publicKey(), "1");
  await expect(page.getByText(/This wallet is new on Stellar/)).toBeVisible();
  await review(page);
  await expect(heading(page)).toHaveText("Send XLM instead of USDC?");
  await both("xlm-new");
  await page.getByRole("button", { name: "Go back" }).tap();
  const open = newStellar().publicKey();
  await fetch("https://friendbot.stellar.org?addr=" + open);
  await fill(page, open, "1");
  await review(page);
  await expect(page.getByRole("dialog")).toContainText("hasn't turned on USDC");
  await both("xlm-off");
  await page.getByRole("button", { name: "Go back" }).tap();
  await giveBack(page);
});

test("a computer and a tablet pay straight from Home", async () => {
  const state = await page.context().storageState();
  for (const [name, width, height, touch] of [
    ["desk", 1440, 900, false],
    ["laptop", 1366, 650, false],
    ["tablet", 1180, 760, true],
    ["upright", 820, 1180, true],
  ] as const) {
    const context = await page.context().browser()!.newContext({ storageState: state, viewport: { width, height }, hasTouch: touch, isMobile: touch });
    const big = await context.newPage();
    const shot = async (what: string) => {
      await big.waitForTimeout(450);
      await picture(big, `${name}-light-${what}`);
      await big.evaluate(() => (document.documentElement.dataset.theme = "dark"));
      await big.waitForTimeout(80);
      await picture(big, `${name}-dark-${what}`);
      await big.evaluate(() => (document.documentElement.dataset.theme = "light"));
    };
    await big.goto("/app#home");
    await expect(big.locator("a.moved")).toBeVisible({ timeout: 20_000 });
    await shot("home");
    if (width >= 1000) {
      // Latest is exactly as tall as the cards, and its rows start at the top without gaps.
      const m = await big.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const rows = [...document.querySelectorAll(".latest li")].map((e) => e.getBoundingClientRect());
        const cards = box(".stack-cards");
        const latest = box(".latest");
        return {
          top: latest.top - cards.top,
          bottom: latest.bottom - cards.bottom,
          first: rows[0].top - latest.top,
          gaps: rows.slice(1).map((r, i) => Math.round(r.top - rows[i].bottom)),
          cut: rows.some((r) => r.bottom > latest.bottom),
          over: document.documentElement.scrollHeight - innerHeight,
        };
      });
      expect.soft(Math.abs(m.top) + Math.abs(m.bottom), JSON.stringify({ name, m })).toBeLessThan(2);
      expect.soft(m.first).toBeLessThan(64);
      expect.soft(m.gaps.every((g) => g <= 1)).toBe(true);
      expect.soft(m.cut).toBe(false);
      console.log("RESULT home " + JSON.stringify({ name, ...m }));
      await big.getByRole("button", { name: "Use our test wallet" }).click();
      await goesTo(big, PAYEE);
      await big.getByRole("button", { name: "$5", exact: true }).click();
      await shot("home-filled");
      await big.getByRole("checkbox", { name: "Split evenly" }).click();
      await expect(big.getByText("All $5.00 is covered")).toBeVisible();
      await shot("home-own");
      await big.getByRole("button", { name: "Review payment" }).click();
      await expect(heading(big)).toHaveText("Check and pay");
      await shot("review");
    }
    for (const p of ["pay", "savings", "activity", "contacts", "settings"]) {
      await big.goto("/app#" + p);
      await big.reload();
      await expect(big.getByRole("heading", { level: 1 })).toBeVisible();
      if (p === "savings") await expect(big.getByRole("slider")).toBeVisible({ timeout: 20_000 });
      if (p === "pay") {
        await big.getByRole("button", { name: /Use our test wallet/ }).click();
        await big.getByRole("button", { name: "$5", exact: true }).click();
        if (touch) await big.getByLabel("How much do they get?").tap();
      }
      await shot(p);
    }
    await context.close();
  }
});
