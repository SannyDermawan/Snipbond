/**
 * Weighs the landing page: what it downloads, how long the processor is busy and how evenly it moves.
 *   node tests/perf/landing.mjs https://snipbond.vercel.app
 * Runs on a machine without a graphics card, so the movement numbers are a worst case. Compare them with each other.
 */
import { chromium } from "@playwright/test";

const url = process.argv[2] ?? "http://localhost:3000";
const RUNS = 3;
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const browser = await chromium.launch();

async function open(phone) {
  const context = await browser.newContext(
    phone
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1536, height: 730 } },
  );
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Performance.enable");
  const kinds = new Map();
  const net = { all: 0, js: 0, pictures: 0, count: 0 };
  cdp.on("Network.responseReceived", (e) => kinds.set(e.requestId, [e.type, e.response.url]));
  cdp.on("Network.loadingFinished", (e) => {
    const [type, from] = kinds.get(e.requestId) ?? [];
    if (!from?.startsWith("http")) return;
    net.all += e.encodedDataLength / 1024;
    if (type === "Script") net.js += e.encodedDataLength / 1024;
    if (type === "Image") {
      net.pictures += e.encodedDataLength / 1024;
      net.count++;
    }
  });
  const busy = async () => {
    const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
    return { task: m.TaskDuration * 1000, script: m.ScriptDuration * 1000, style: m.RecalcStyleDuration * 1000 };
  };
  return { context, page, cdp, net, busy };
}
/** Time between frames while `during` runs, and how much of that time the page's main thread was busy. */
async function movement(page, busy, during) {
  await page.evaluate(() => {
    window.__f = [];
    window.__go = true;
    let last = performance.now();
    const next = (now) => {
      window.__f.push(now - last);
      last = now;
      if (window.__go) requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  });
  const [a, from] = [await busy(), Date.now()];
  await during();
  const [b, took] = [await busy(), Date.now() - from];
  const f = await page.evaluate(() => ((window.__go = false), window.__f.slice(2)));
  const sorted = [...f].sort((x, y) => x - y);
  return {
    busyPercent: ((b.task - a.task) / took) * 100,
    framesPerSecond: (f.length / took) * 1000,
    slowestFrame95: sorted[Math.floor(sorted.length * 0.95)],
    longFrames: f.filter((x) => x > 50).length,
  };
}
const row = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v * 10) / 10]));
const middle = (rows) => row(Object.fromEntries(Object.keys(rows[0]).map((k) => [k, median(rows.map((r) => r[k]))])));

for (const phone of [true, false]) {
  const name = phone ? "phone" : "laptop";
  const [first, still, switching] = [[], [], []];
  for (let i = 0; i < RUNS; i++) {
    const { context, page, cdp, net, busy } = await open(phone);
    await page.addInitScript(() => {
      window.__p = { lcp: 0, blocked: 0 };
      const watch = (type, use) => new PerformanceObserver((l) => l.getEntries().forEach(use)).observe({ type, buffered: true });
      watch("largest-contentful-paint", (e) => (window.__p.lcp = e.startTime));
      watch("longtask", (e) => (window.__p.blocked += Math.max(0, e.duration - 50)));
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
    await page.goto(url, { waitUntil: "commit" });
    await page.locator(".gp.ready").first().waitFor({ timeout: 90_000 });
    const heroReady = await page.evaluate(() => performance.now());
    const atReady = { ...net };
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(6000);
    const p = await page.evaluate(() => window.__p);
    const b = await busy();
    first.push({
      heroReady,
      lcp: p.lcp,
      blocked: p.blocked,
      busy: b.task,
      kbAtHero: atReady.all,
      kbAll: net.all,
      kbPictures: net.pictures,
      pictures: net.count,
      kbScripts: net.js,
    });
    still.push(await movement(page, busy, () => page.waitForTimeout(7000)));
    switching.push(
      await movement(page, busy, async () => {
        for (const k of ["uk", "br", "usdy", "mx", "us"]) {
          await page.evaluate((x) => document.querySelector(`#pk [data-k=${x}]`).click(), k);
          await page.waitForTimeout(1300);
        }
      }),
    );
    await context.close();
  }
  console.log("RESULT", name, "first visit", JSON.stringify(middle(first)));
  console.log("RESULT", name, "watching the hero", JSON.stringify(middle(still)));
  console.log("RESULT", name, "switching bonds", JSON.stringify(middle(switching)));
}
await browser.close();
