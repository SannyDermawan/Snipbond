/**
 * Loads the app the way a mid-range phone on a slow mobile connection would, and prints the numbers.
 * Same phone profile as Lighthouse's mobile test: 4 times slower processor, 1.6 Mbps, 150 ms delay.
 *   node tests/perf/measure.mjs https://snipbond.vercel.app
 */
import { chromium } from "@playwright/test";

const url = process.argv[2] ?? "http://localhost:3000";
const RUNS = 5;
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const browser = await chromium.launch();

async function phone(storage) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    storageState: storage,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  const bytes = { js: 0, all: 0 };
  const kinds = new Map();
  cdp.on("Network.responseReceived", (e) => kinds.set(e.requestId, [e.type, e.response.url]));
  cdp.on("Network.loadingFinished", (e) => {
    const [type, from] = kinds.get(e.requestId) ?? [];
    if (!from?.startsWith(url)) return;
    bytes.all += e.encodedDataLength;
    if (type === "Script") bytes.js += e.encodedDataLength;
  });
  await page.addInitScript(() => {
    window.__p = { lcp: 0, cls: 0, blocked: 0, slowest: 0 };
    const watch = (type, use, more = {}) =>
      new PerformanceObserver((l) => l.getEntries().forEach(use)).observe({ type, buffered: true, ...more });
    watch("largest-contentful-paint", (e) => (window.__p.lcp = e.startTime));
    watch("layout-shift", (e) => e.hadRecentInput || (window.__p.cls += e.value));
    watch("longtask", (e) => (window.__p.blocked += Math.max(0, e.duration - 50)));
    watch("event", (e) => e.interactionId && (window.__p.slowest = Math.max(window.__p.slowest, e.duration)), {
      durationThreshold: 16,
    });
  });
  const slow = async () => {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
  };
  return { context, page, bytes, slow };
}

async function load(name, storage, ready, tour) {
  const rows = [];
  for (let i = 0; i < RUNS; i++) {
    const { context, page, bytes, slow } = await phone(storage);
    await slow();
    await page.goto(url + "/app", { waitUntil: "commit" });
    await page.locator(ready).first().waitFor({ timeout: 90_000 });
    const usable = await page.evaluate(() => performance.now());
    await page.waitForTimeout(3000);
    const first = await page.evaluate(() => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0);
    const loaded = await page.evaluate(() => ({ ...window.__p }));
    const size = { ...bytes };
    let slowest = 0;
    if (tour) {
      await page.evaluate(() => (window.__p.slowest = 0));
      for (const h of ["pay", "savings", "activity", "contacts", "home"]) {
        const link = page.locator(`a[href="#${h}"]:visible`).first();
        if (await link.count()) await link.tap();
        await page.waitForTimeout(700);
      }
      slowest = await page.evaluate(() => window.__p.slowest);
    }
    rows.push({ first, lcp: loaded.lcp, usable, blocked: loaded.blocked, cls: loaded.cls, js: size.js / 1024, all: size.all / 1024, slowest });
    await context.close();
  }
  const out = Object.fromEntries(Object.keys(rows[0]).map((k) => [k, Math.round(median(rows.map((r) => r[k])) * 1000) / 1000]));
  console.log("RESULT", name, JSON.stringify(out));
}

const GATE = 'button:has-text("account")';
await load("first visit", undefined, GATE, false);

// Open one account at normal speed, then measure a returning visitor.
const { context, page } = await phone();
await page.goto(url + "/app");
await page.getByRole("button", { name: /Create a/ }).click();
const HOME = 'a[href="#pay"]:visible';
await page.locator(HOME).first().waitFor({ timeout: 200_000 });
const loaded = page.locator("main [data-total], main .bal").first();
await loaded.waitFor({ timeout: 60_000 });
const storage = await context.storageState();
await context.close();
await load("returning visit", storage, "main [data-total], main .bal", true);
await browser.close();
