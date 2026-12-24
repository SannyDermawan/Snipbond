import { expect, test } from "@playwright/test";
import { giveBack, openAccount, picture } from "./helpers";

const SIZES = [
  [1440, 900],
  [1536, 730],
  [1366, 650],
  [1920, 1000],
  [390, 844],
  [360, 740],
];
const PAGES = ["/", "/status", "/app#home", "/app#pay", "/app#savings", "/app#activity", "/app#contacts", "/app#settings"];

test("no page scrolls sideways, on any screen", async ({ page }) => {
  await openAccount(page);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    for (const path of PAGES) {
      await page.goto(path);
      if (path.startsWith("/app")) await expect(page.locator("main h1, main h2").first()).toBeVisible();
      if (path === "/status") await expect(page.getByText("TESOURO", { exact: true })).toBeVisible();
      await page.waitForTimeout(300);
      const extra = await page.evaluate(() => {
        window.scrollTo({ left: 500 });
        const moved = window.scrollX;
        window.scrollTo({ left: 0 });
        return moved;
      });
      expect.soft(extra, `${path} at ${width}`).toBe(0);
      if (width === 390 && path !== "/") await picture(page, "phone-" + (path.split("#")[1] ?? "status"));
      if (width === 1440 && path === "/status") await picture(page, "status");
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await giveBack(page);
});

test("respects reduced motion", async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForTimeout(1500);
  const a = await page.screenshot();
  await page.waitForTimeout(2500);
  const b = await page.screenshot();
  expect(a.equals(b)).toBe(true);
  await page.close();
});

test("the bond picker works with the keyboard", async ({ page }) => {
  await page.goto("/");
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const name = await page.evaluate(() => document.activeElement?.textContent ?? "");
    if (/Mexico/.test(name)) break;
  }
  await page.keyboard.press("Enter");
  await expect(page.getByText("CETES").first()).toBeVisible();
});
