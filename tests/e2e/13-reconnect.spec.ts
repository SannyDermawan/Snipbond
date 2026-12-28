import { expect, type Page, type Route } from "@playwright/test";
import { createAccount, leave, log, picture, test } from "./helpers";

/** A phone on a weak connection: requests get lost, the app must open anyway. */
test.describe.configure({ mode: "serial" });
let page: Page;
const NOTICE = /We cannot reach the test network/;
const SERVERS = /horizon-testnet\.stellar\.org|\/api\/market/;
const total = () => page.locator("[data-total]");
/** Loses the first `times` tries of every address the app reads. Returns how many were lost. */
async function lose(times: number, how: (r: Route) => Promise<void>) {
  const tries = new Map<string, number>();
  const count = { lost: 0 };
  await page.route(SERVERS, async (r) => {
    const n = tries.get(r.request().url()) ?? 0;
    tries.set(r.request().url(), n + 1);
    if (n >= times) return r.continue();
    count.lost++;
    await how(r);
  });
  return count;
}
const calm = () => page.unrouteAll({ behavior: "ignoreErrors" });
/** Opens the app again and reports whether the warning ever showed. */
async function reopen() {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.body?.innerText.includes("We cannot reach the test network")) document.documentElement.dataset.warned = "yes";
    }).observe(document, { childList: true, subtree: true });
  });
  const from = Date.now();
  await page.reload();
  await expect(total()).toBeVisible({ timeout: 40_000 });
  return { seconds: (Date.now() - from) / 1000, warned: (await page.locator("html").getAttribute("data-warned")) === "yes" };
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ viewport: { width: 412, height: 860 }, hasTouch: true, isMobile: true });
  await createAccount(page);
});
test.afterAll(() => leave(page));

for (const [name, how] of [
  ["lost on the way", (r: Route) => r.abort("connectionreset")],
  ["refused because the network is busy", (r: Route) => r.fulfill({ status: 429, body: "{}" })],
  ["answered with a server error", (r: Route) => r.fulfill({ status: 503, body: "busy" })],
] as const)
  test(`opens by itself when every request is first ${name}`, async () => {
    const count = await lose(1, how);
    const seen = await reopen();
    log("reopened", { name, ...seen, ...count });
    expect(count.lost).toBeGreaterThan(3);
    expect(seen.warned).toBe(false);
    await calm();
  });

test("a real outage is said, and it recovers without a press", async () => {
  await page.route(SERVERS, (r) => r.abort());
  await page.reload();
  await expect(page.getByText(NOTICE)).toBeVisible({ timeout: 30_000 });
  await picture(page, "reconnect-notice");
  await calm();
  await expect(total()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(NOTICE)).toHaveCount(0);
});

test("coming back to the tab reads again at once", async () => {
  const see = (state: string) =>
    page.evaluate((s) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => s });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  // What a phone does to a page in the background: its requests die.
  await page.route(SERVERS, (r) => r.abort());
  await see("hidden");
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await page.waitForTimeout(6000);
  await expect(page.getByText(NOTICE)).toHaveCount(0);
  await calm();
  const asked = page.waitForRequest(/horizon-testnet/, { timeout: 5000 });
  await see("visible");
  await asked;
  await expect(total()).toBeVisible();
  await expect(page.getByText(NOTICE)).toHaveCount(0);
});

test("opens every time on a slow phone connection", async () => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 100_000, uploadThroughput: 40_000 });
  const all = [];
  for (let i = 0; i < 5; i++) all.push(await reopen());
  log("slow phone", { all });
  expect(all.filter((x) => x.warned)).toHaveLength(0);
});
