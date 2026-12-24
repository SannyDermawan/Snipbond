import { expect } from "@playwright/test";
import { log, picture, test } from "./helpers";

/** The page before everything has arrived. The finished look is checked elsewhere. */
const HERO = /\/img\/(pad_us|phone|strip_us|scA_r|scB_r|shade)\.avif/;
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

/** Which bond each part of the first view shows, and whether its pictures are really there. */
const shows = () => {
  const colours: Record<string, string> = { "#2257d6": "us", "#0b9466": "mx", "#12a63d": "br", "#dc1f3c": "uk", "#06a9c4": "usdy" };
  const root = getComputedStyle(document.documentElement).getPropertyValue("--a").trim();
  const hex = root.startsWith("#") ? root : `#${(root.match(/\d+/g) ?? []).slice(0, 3).map((n) => (+n).toString(16).padStart(2, "0")).join("")}`;
  const now = document.querySelectorAll<HTMLElement>("#st .gp.ready:not(.out)");
  const picture = (name: string) => {
    const e = now[0]?.querySelector<HTMLImageElement>(`[data-p=${name}]`);
    return e?.complete && e.naturalWidth ? e.src.replace(/.*_(\w+)\.avif/, "$1") : "not there";
  };
  const pressed = [...document.querySelectorAll<HTMLElement>("#pk [aria-pressed=true]")].map((b) => b.dataset.k).join();
  return { bonds: now.length, colours: colours[hex] ?? hex, pressed, pad: picture("pad"), strip: picture("strip") };
};

for (const [name, wait, slower] of [
  ["slow connection", 1500, 1],
  ["slow computer", 0, 6],
] as const)
  test(`the bond, its slice, the colours and the button always agree: ${name}`, async ({ page }) => {
    await page.route(/\/img\/(pad|strip)_(mx|br|uk|usdy)\./, async (route) => {
      await new Promise((r) => setTimeout(r, wait * (0.4 + Math.random())));
      await route.continue().catch(() => {});
    });
    await page.goto("/");
    await expect(page.locator(".gp.ready")).toBeVisible();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: slower });
    let looks = 0;
    const agree = async (forMs: number) => {
      const until = Date.now() + forMs;
      do {
        const s = await page.evaluate(shows);
        expect(+(await page.locator('#st .gp.ready:not(.out) [data-p=sv]').innerText()).slice(1)).toBeLessThanOrEqual(120);
      expect(s, JSON.stringify(s)).toEqual({ bonds: 1, colours: s.pressed, pressed: s.pressed, pad: s.pressed, strip: s.pressed });
        looks++;
      } while (Date.now() < until);
      return (await page.evaluate(shows)).pressed;
    };
    const press = (k: string) => page.evaluate((x) => document.querySelector<HTMLElement>(`#pk [data-k=${x}]`)!.click(), k);
    // One at a time, looking all the while.
    for (const k of ["uk", "usdy"]) {
      await press(k);
      expect(await agree(4000)).toBe(k);
    }
    // Quick presses in a row. Only the last one may win.
    for (const k of ["br", "uk", "mx", "us", "usdy", "br", "uk"]) {
      await press(k);
      await agree(120);
    }
    expect(await agree(4000)).toBe("uk");
    for (let i = 0; i < 30; i++) await press(["us", "mx", "br", "uk", "usdy"][i % 5]);
    expect(await agree(4000)).toBe("usdy");
    await expect(page.locator("#st .gp")).toHaveCount(1);
    await expect(page.locator("#pk [aria-busy]")).toHaveCount(0);
    log("landing", { switching: name, looks, mixed: 0 });
  });

test("a bond whose picture is lost leaves the page as it was", async ({ page }) => {
  await page.route(/pad_uk/, (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".gp.ready")).toBeVisible();
  await page.locator("#pk [data-k=uk]").click();
  await expect(page.locator("#pk [data-k=uk]")).toHaveAttribute("aria-busy", "");
  await expect(page.locator("#pk [aria-busy]")).toHaveCount(0, { timeout: 15_000 });
  expect(await page.evaluate(shows)).toEqual({ bonds: 1, colours: "us", pressed: "us", pad: "us", strip: "us" });
});

// The bond buttons keep clear of the menu, the phone keeps clear of the buttons, and nothing runs off the side.
for (const [width, height] of [
  [1366, 768],
  [1366, 650],
  [1536, 730],
  [1920, 900],
  [1920, 1080],
  [1280, 610],
  [1024, 768],
  [1180, 820],
  [820, 1180],
  [768, 1024],
  [412, 915],
  [390, 844],
  [360, 640],
])
  test(`first view has room, ${width} by ${height}`, async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto("/");
    await expect(page.locator(".gp.ready")).toBeVisible();
    await expect(page.locator("#pw.ready")).toBeVisible();
    await page.waitForTimeout(1800);
    const box = await page.evaluate(() => {
      const of = (s: string) => {
        const b = document.querySelector(s)!.getBoundingClientRect();
        return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) };
      };
      return {
        menu: of("nav .bt"),
        picker: of("#pk"),
        thumb: of("#pk img"),
        phone: of("#pw"),
        end: of("h1 .t2"),
        start: of("h1 .t1"),
        text: of(".hp"),
        slider: of(".amt"),
        aside: document.documentElement.scrollWidth - innerWidth,
      };
    });
    log("landing", { width, height, menuToButtons: box.picker.top - box.menu.bottom, buttonsToPhone: box.phone.top - box.picker.bottom, phoneToHeadline: box.end.top - box.phone.bottom, textToSlider: box.slider.top - box.text.bottom });
    await picture(page, `room-${width}x${height}`);
    expect(box.aside).toBeLessThanOrEqual(0);
    expect(box.start.top - box.menu.bottom).toBeGreaterThanOrEqual(8);
    if (width > 860) {
      expect(box.picker.top - box.menu.bottom).toBeGreaterThanOrEqual(36);
      expect(box.thumb.top).toBeGreaterThanOrEqual(box.picker.top - 2);
      expect(box.phone.top - box.picker.bottom).toBeGreaterThanOrEqual(10);
      expect(box.end.top - box.phone.bottom).toBeGreaterThanOrEqual(8);
      expect(box.slider.top - box.text.bottom).toBeGreaterThanOrEqual(8);
    }
    await page.close();
  });
