import { expect } from "@playwright/test";
import { giveBack, openAccount, picture, test } from "./helpers";

const SIZES = [
  [1440, 900],
  [1536, 730],
  [1366, 650],
  [1920, 1000],
  [1024, 768],
  [820, 1180],
  [412, 915],
  [393, 852],
  [360, 740],
];
const PAGES = ["/", "/status", "/claim/" + "0".repeat(72), "/app#home", "/app#pay", "/app#savings", "/app#activity", "/app#contacts", "/app#settings"];

test("no page scrolls sideways, on any screen", async ({ page }) => {
  await openAccount(page);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    for (const path of PAGES) {
      await page.goto(path);
      if (path.startsWith("/app")) await expect(page.locator("header h1")).toBeVisible();
      if (path === "/status") await expect(page.locator("section.real").getByText("Brazilian government bonds")).toBeVisible();
      await page.waitForTimeout(300);
      const extra = await page.evaluate(() => {
        window.scrollTo({ left: 500 });
        const moved = window.scrollX;
        window.scrollTo({ left: 0 });
        return moved;
      });
      expect.soft(extra, `${path} at ${width}`).toBe(0);
      if (path.startsWith("/app")) {
        // Everything you can press is big enough for a thumb.
        const small = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>("nav a, .btn, .acct, .x, .fix, .chips button, .tabs button, .periods button, .quick button, .even, .own, .picks button, .pill, .moved, summary, .list button")]
            .filter((e) => e.offsetParent && e.getBoundingClientRect().height < 36)
            .map((e) => e.textContent),
        );
        if (width < 1200) expect.soft(small, `${path} at ${width}`).toEqual([]);
      }
      if (width === 820 && path.startsWith("/app")) await picture(page, "tablet-" + path.split("#")[1]);
      if (width === 412 && path !== "/") await picture(page, "phone-" + (path.split("#")[1] ?? "status"));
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
