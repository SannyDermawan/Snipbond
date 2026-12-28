import { expect, type Page } from "@playwright/test";
import sharp from "sharp";
import { closeDetails, createAccount, details, done, fill, giveBack, goesTo, heading, leave, newStellar, next, pay, PAYEE, picks, picture, review, test } from "./helpers";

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
test.afterAll(() => leave(page));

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
  await expect(page.getByText("Just testing? Use this, no wallet needed")).toBeVisible();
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
  await expect(page.locator("a.moved")).toBeVisible({ timeout: 20_000 });
  await both("home");
  await page.getByRole("main").getByRole("link", { name: "Pay someone" }).tap();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pay");
  await page.waitForTimeout(400);
  await picture(page, "phone-light-pay-start");
  await page.getByRole("button", { name: /Use our test wallet/ }).tap();
  await goesTo(page, PAYEE);
  const am = page.getByLabel("How much?");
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

const amounts = async () =>
  (await page.locator(".picks .sum, .picks .own input").evaluateAll((all) =>
    all.map((e) => Number((e instanceof HTMLInputElement ? e.value : e.textContent!).replace("$", ""))),
  )) as number[];
const sum = (all: number[]) => Math.round(all.reduce((a, b) => a + b, 0) * 100) / 100;

test("paying needs no choice, and the savings that earn least pay", async () => {
  // The page itself has no bonds, rates or boxes on it.
  await expect(page.locator(".pay")).not.toContainText(/bonds|%|evenly/i);
  await expect(page.locator(".pay [role=checkbox]")).toHaveCount(0);
  await expect(page.locator(".cut")).toContainText("They get$5.00You still have");
  await details(page);
  await expect(evenly()).not.toBeChecked();
  const rows = await page.locator(".picks li").evaluateAll((all) =>
    all.map((li) => ({
      rate: Number(li.querySelector("small")!.textContent!.match(/[\d.]+/)![0]),
      pays: Number(li.querySelector(".sum")?.textContent!.slice(1) ?? 0),
    })),
  );
  expect(sum(rows.map((r) => r.pays))).toBe(5);
  const paying = rows.filter((r) => r.pays).map((r) => r.rate);
  const staying = rows.filter((r) => !r.pays).map((r) => r.rate);
  expect(staying.length).toBeGreaterThan(0);
  expect(Math.max(...paying)).toBeLessThanOrEqual(Math.min(...staying));
  await both("details");

  // Without the one that pays most, the next lowest steps in.
  const uk = picks(page).filter({ hasText: "UK government bonds" });
  await uk.tap();
  await expect(uk).not.toBeChecked();
  expect(sum(await amounts())).toBe(5);
  await uk.tap();
});

test("split evenly takes the same from each one", async () => {
  await evenly().tap();
  await expect(evenly()).toBeChecked();
  for (const box of await picks(page).all()) await expect(box).toBeChecked();
  expect(sum(await amounts())).toBe(5);
  await expect(page.locator(".picks .stays")).toHaveCount(0);
  await both("details-even");
  // Without one bond, the others still pay the same as each other.
  const uk = picks(page).filter({ hasText: "UK government bonds" });
  const same = async () => {
    await expect(evenly()).toBeChecked();
    await expect(uk).not.toBeChecked();
    expect(await amounts()).toEqual([1.25, 1.25, 1.25, 1.25]);
  };
  await uk.tap();
  await same();
  await both("details-even-without-uk");
  // It also works the other way round: first the ticks, then the split.
  await evenly().tap();
  await expect(evenly()).not.toBeChecked();
  await evenly().tap();
  await same();
  // And from amounts someone typed.
  await page.getByRole("button", { name: "Type my own amounts" }).tap();
  await evenly().tap();
  await same();
  await uk.tap();
  await expect(evenly()).toBeChecked();
  await expect(page.locator(".picks .stays")).toHaveCount(0);
  await evenly().tap();
  await expect(evenly()).not.toBeChecked();
});

test("someone can type what each bond pays", async () => {
  await page.getByRole("button", { name: "Type my own amounts" }).tap();
  await expect(page.getByText("All $5.00 is covered")).toBeVisible();
  const brazil = page.getByLabel("Dollars from Brazilian government bonds");
  await brazil.tap();
  await expect(keys()).toBeVisible();
  // The field stays above the keys.
  await page.waitForTimeout(500);
  const [field, pad] = [await brazil.boundingBox(), await keys().boundingBox()];
  expect(field!.y).toBeGreaterThanOrEqual(0);
  expect(field!.y + field!.height).toBeLessThan(pad!.y);
  await press("3");
  await both("own-keys");
  await press("Done");
  await expect(brazil).toHaveValue("3.00");
  await expect(page.getByText(/too much\./)).toBeVisible();
  // Closing the sheet does not hide the problem.
  await closeDetails(page);
  await expect(page.getByText(/too much\./)).toBeVisible();
  await expect(next(page)).toBeDisabled();
  await page.getByRole("button", { name: "Take it off" }).tap();
  await expect(next(page)).toBeEnabled();
  await details(page);
  await expect(page.getByText("All $5.00 is covered")).toBeVisible();
  await both("own");
  await closeDetails(page);

  // A new amount keeps being covered.
  await page.getByRole("group", { name: "Common amounts" }).getByRole("button", { name: "$1", exact: true }).tap();
  await details(page);
  await expect(page.getByText("All $1.00 is covered")).toBeVisible();
  expect(sum(await amounts())).toBe(1);

  // Nothing ticked is said plainly, with a way out.
  for (const box of await picks(page).all()) if (await box.isChecked()) await box.tap();
  await expect(page.getByText("Pick at least one to pay from.")).toBeVisible();
  await page.getByRole("button", { name: "Use all my bonds" }).tap();
  await expect(page.getByRole("button", { name: "Type my own amounts" })).toBeVisible();
  expect(sum(await amounts())).toBe(1);
  await closeDetails(page);
});

/** How far the ink of the amount reaches past its own left and right side, in screen dots. */
async function ink(p: Page) {
  const box = await p.evaluate(() => {
    const fit = document.querySelector<HTMLElement>("#am")!.parentElement!;
    const b = fit.getBoundingClientRect();
    return { x: b.x - 4, y: b.y, width: b.width + 24, height: b.height };
  });
  const { data, info } = await sharp(await p.screenshot({ clip: box })).greyscale().raw().toBuffer({ resolveWithObject: true });
  let [left, right] = [info.width, 0];
  for (let i = 0; i < data.length; i++)
    if (Math.abs(data[i] - data[info.width - 1]) > 60) {
      left = Math.min(left, i % info.width);
      right = Math.max(right, i % info.width);
    }
  return { left, right };
}
test("no digit of the amount is cut off, short or long, at rest or while typing", async () => {
  const am = page.getByLabel("How much?");
  for (const theme of ["light", "dark"])
    for (const width of [320, 360, 412]) {
      await page.setViewportSize({ width, height: 860 });
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      for (const value of ["", "7", "1.00", "10.00", "1234.57", "250000.00"]) {
        await am.fill(value);
        for (const typing of [true, false]) {
          if (typing) await am.focus();
          else await am.blur();
          await page.waitForTimeout(typing ? 450 : 350);
          await page.addStyleTag({ content: "#am{caret-color:transparent!important}.fit.bare::after{visibility:hidden}" });
          const shown = await ink(page);
          // The same text as plain letters, which nothing can cut.
          await page.evaluate(() => {
            const input = document.querySelector<HTMLInputElement>("#am")!;
            const plain = document.createElement("span");
            plain.id = "plain";
            plain.textContent = input.value || "0";
            plain.style.cssText = "grid-area:1/1;white-space:pre;text-align:left";
            input.parentElement!.append(plain);
            input.parentElement!.classList.add("bare");
          });
          const whole = await ink(page);
          const fits = await page.evaluate(() => {
            document.querySelector("#plain")!.remove();
            document.querySelector("#am")!.parentElement!.classList.remove("bare");
            const card = document.querySelector(".amount")!.getBoundingClientRect();
            const fit = document.querySelector("#am")!.parentElement!.getBoundingClientRect();
            return { right: card.right - fit.right, left: fit.left - card.left, over: document.documentElement.scrollWidth - innerWidth };
          });
          const at = JSON.stringify({ theme, width, value, typing, shown, whole, fits });
          expect.soft(Math.abs(shown.right - whole.right) + Math.abs(shown.left - whole.left), at).toBeLessThanOrEqual(1);
          expect.soft(Math.min(fits.left, fits.right), at).toBeGreaterThan(10);
          expect.soft(fits.over, at).toBeLessThanOrEqual(0);
        }
        if (["", "1.00", "1234.57", "250000.00"].includes(value) && width === 360) {
          await page.evaluate(() => scrollTo(0, 0));
          await page.locator(".amount").screenshot({ path: `out/pictures/edge-${theme}-${value || "0"}.png` });
        }
      }
    }
  await page.setViewportSize({ width: 412, height: 860 });
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await page.goto("/app#home");
  await fill(page, PAYEE, "1.00");
});

test("a payment with its own amounts goes through", async ({ browser }) => {
  await details(page);
  await page.getByRole("button", { name: "Type my own amounts" }).tap();
  await closeDetails(page);
  await review(page);
  await expect(heading(page)).toHaveText(/^Pay .+\?$/);
  await both("review");
  await pay(page);
  await both("sent");
  // The copy button says that it worked, and the link opens for someone without any wallet.
  const row = page.getByRole("button", { name: "Copy a receipt link" });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await expect(row).toContainText(/Copy$/);
  await row.tap();
  await expect(row).toContainText(/Copied$/);
  await both("copied");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/r\/[0-9a-f]{64}$/);
  const stranger = await browser.newContext();
  const theirs = await stranger.newPage();
  await theirs.goto(link);
  await expect(theirs.getByText("$1.00").first()).toBeVisible({ timeout: 20_000 });
  expect(await theirs.evaluate(() => localStorage.getItem("snipbond.session"))).toBeNull();
  await picture(theirs, "receipt-stranger");
  await stranger.close();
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
  await page.getByRole("button", { name: "Add a contact" }).tap();
  await page.getByLabel("Name").fill("Jo");
  await page.getByLabel("Wallet address").fill("0x5fbdef06ad1a0dc828e4ca88c7618f3bcd76cb81");
  for (const n of ["Base", "Polygon"]) await page.getByRole("checkbox", { name: n }).tap();
  await both("contact-add");
  await page.getByRole("button", { name: "Save contact" }).tap();
  await both("contacts-jo");
  // Edit and Pay sit beside the name, and leave it room.
  const [who, edit, payJo] = await Promise.all(
    [page.locator(".people .who"), page.getByRole("button", { name: "Edit Jo" }), page.getByRole("button", { name: "Pay Jo" })].map(
      async (l) => (await l.boundingBox())!,
    ),
  );
  expect(who.width).toBeGreaterThan(150);
  expect(edit.x).toBeGreaterThanOrEqual(who.x + who.width);
  expect(payJo.x).toBeGreaterThanOrEqual(edit.x + edit.width);
  await page.getByRole("button", { name: "Pay Jo" }).tap();
  await page.getByRole("button", { name: "Arbitrum" }).tap();
  await both("contact-pay");
  // Someone new comes first and largest. Saved people are below, and smaller.
  await page.goto("/app#home");
  await page.goto("/app#pay");
  const [slot, saved] = await Promise.all(
    [page.locator(".who-gets .slot"), page.getByRole("group", { name: "Saved people" }).getByRole("button", { name: "Jo" })].map(
      async (l) => (await l.boundingBox())!,
    ),
  );
  expect(slot.y + slot.height).toBeLessThanOrEqual(saved.y);
  expect(slot.height).toBeGreaterThan(saved.height);
  await both("pay-start-contacts");
  await page.goto("/app#contacts");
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
      await details(big);
      await shot("home-details");
      await big.getByRole("checkbox", { name: "Split evenly" }).click();
      await closeDetails(big);
      await big.locator(".band .much").screenshot({ path: `out/pictures/edge-home-${name}.png` });
      await next(big).click();
      await expect(heading(big)).toHaveText(/^Pay .+\?$/);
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
        if (touch) await big.getByLabel("How much?").tap();
      }
      await shot(p);
    }
    await context.close();
  }
});
