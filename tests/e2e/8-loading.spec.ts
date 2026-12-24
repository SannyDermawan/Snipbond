import { expect, test } from "@playwright/test";
import { log, picture } from "./helpers";

/** The page before everything has arrived. The finished look is checked elsewhere. */
const HERO = /\/img\/(pad_us|phone|strip_us|scA_r|scB_r|shade)\.webp/;
const loose = ["#gp", "#pw"];

test("the first view is tidy before its pictures arrive", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route(HERO, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("savings.");
  await page.waitForTimeout(1500);
  for (const id of loose) await expect(page.locator(id)).toBeHidden();
  await expect(page.locator("h1 .t1")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open app" }).nth(1)).toBeVisible();
  await picture(page, "loading-held");
  release();
  for (const id of loose) await expect(page.locator(id)).toBeVisible();
  await page.waitForTimeout(1500);
  await picture(page, "loading-released");
});

test("a lost picture leaves no loose words", async ({ page }) => {
  await page.route(HERO, (route) => route.abort());
  await page.goto("/");
  await page.waitForTimeout(12_000);
  for (const id of loose) await expect(page.locator(id)).toBeHidden();
  await picture(page, "loading-failed");
});

test("without scripts the headline still stands", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto("/");
  await expect(page.locator("h1 .t1")).toBeVisible();
  for (const id of loose) await expect(page.locator(id)).toBeHidden();
  await picture(page, "loading-no-scripts");
  await page.close();
});

for (const [width, height] of [
  [390, 844],
  [1366, 768],
  [1920, 1000],
])
  test(`slow connection, frame by frame, ${width} wide`, async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width, height } });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: 200_000,
      uploadThroughput: 90_000,
    });
    await page.addInitScript(() => {
      const w = window as unknown as { moved: number };
      w.moved = 0;
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) w.moved += (e as unknown as { value: number }).value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    const from = Date.now();
    await page.goto("/", { waitUntil: "commit" });
    let shot = 0;
    let ready = 0;
    while (Date.now() - from < 45_000) {
      const state = await page.evaluate((ids) => {
        const box = document.querySelector("#gp");
        // The words count as loose when they show without their scale.
        const scaled = !!(document.getElementById("fr")?.style.transform && document.getElementById("pf")?.style.transform);
        const seen = ids.some((i) => {
          const e = document.querySelector(i);
          return !!e && getComputedStyle(e).visibility === "visible";
        });
        // Nothing is on the screen before the first paint, so nothing can be loose.
        const painted = performance.getEntriesByName("first-contentful-paint").length > 0;
        return { there: !!box && painted, scaled, seen, done: ids.every((i) => document.querySelector(i)?.classList.contains("ready")) };
      }, loose);
      expect(state.there && state.seen && !state.scaled).toBe(false);
      if (shot < 12) await picture(page, `slow-${width}-${String(shot++).padStart(2, "0")}`);
      if (state.done && (ready ||= Date.now() - from) && Date.now() - from > ready + 1500) break;
      await page.waitForTimeout(250);
    }
    await picture(page, `slow-${width}-ready`);
    const moved = await page.evaluate(() => (window as unknown as { moved: number }).moved);
    log("landing", { width, readyAfter: ready, layoutShift: Math.round(moved * 1000) / 1000 });
    expect(ready).toBeGreaterThan(0);
    expect(moved).toBeLessThan(0.1);
    await page.close();
  });
