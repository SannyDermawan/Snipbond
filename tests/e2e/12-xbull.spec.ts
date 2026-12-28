import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, type BrowserContext, type Page } from "@playwright/test";
import { Keypair } from "@stellar/stellar-sdk";
import { fill, heading, log, owes, pay, PAYEE, review, STARTS_WITH, test } from "./helpers";

/**
 * The real xBull extension, as the Chrome Web Store hands it out today, with a wallet made for this run.
 * Only this file downloads it, and only while testing.
 */
const STORE =
  "https://clients2.google.com/service/update2/crx?response=redirect&prodversion=140.0&acceptformat=crx2,crx3&x=id%3Domajpeaffjgmlpmhbfdjepdejoemifpe%26uc";
const PASSWORD = "Only-4-this-test!";

async function extension() {
  const dir = join(tmpdir(), "xbull");
  if (existsSync(join(dir, "manifest.json"))) return dir;
  const crx = Buffer.from(await (await fetch(STORE)).arrayBuffer());
  expect(crx.subarray(0, 4).toString()).toBe("Cr24");
  // A store file is a signed header followed by an ordinary zip.
  const zip = crx.subarray(12 + crx.readUInt32LE(8));
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + ".zip", zip);
  execFileSync("unzip", ["-qo", dir + ".zip", "-d", dir]);
  return dir;
}

let context: BrowserContext;
let home: string;
let version: string;
let shots = 0;
test.beforeAll(async ({ baseURL }) => {
  const dir = await extension();
  version = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")).version;
  context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "profile-")), {
    channel: "chromium",
    baseURL,
    viewport: { width: 1280, height: 860 },
    args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  home = `chrome-extension://${new URL(worker.url()).host}/index.html`;
});
test.afterAll(() => context?.close());

const windows = () => context.pages().filter((p) => p.url().includes("sign-from-background"));
/** Says yes in every window xBull opens, and types the password when it asks, until `over`. */
async function approve(over: () => Promise<boolean>) {
  const pressed = new Set<string>();
  await expect
    .poll(
      async () => {
        for (const win of windows()) {
          try {
            const password = win.locator('input[type="password"]').last();
            if (await password.isVisible()) {
              await password.fill(PASSWORD);
              await win.screenshot({ path: `out/pictures/xbull-${++shots}-password.png` });
              await win.getByRole("button", { name: "Confirm" }).last().click({ timeout: 3000 });
              continue;
            }
            const yes = win.getByRole("button", { name: /^\s*(Accept|Confirm)\s*$/ }).last();
            if (await yes.isEnabled({ timeout: 1500 })) {
              const text = (await win.locator("body").innerText()).slice(0, 600);
              if (!pressed.has(text)) log("xbull asks", { text });
              pressed.add(text);
              await win.screenshot({ path: `out/pictures/xbull-${++shots}-asks.png` });
              await yes.click({ timeout: 3000 });
            }
          } catch {
            // The window closed or is still drawing. The next look tells.
          }
        }
        return over();
      },
      { timeout: 120_000, intervals: [1000] },
    )
    .toBe(true);
}

test("the real xBull connects, gets its bonds after one approval, and pays", async () => {
  const keys = owes(Keypair.random());
  const wallet: Page = await context.newPage();
  await wallet.goto(home + "#/create-account");
  await wallet.getByRole("button", { name: "Import Secret Key" }).click();
  await wallet.getByPlaceholder("Password").fill(PASSWORD);
  await wallet.getByRole("button", { name: "Continue" }).click();
  await wallet.locator('input[formcontrolname="secretKey"]').fill(keys.secret());
  await wallet.locator('input[formcontrolname="confirmPassword"]').fill(PASSWORD);
  await wallet.getByRole("button", { name: "Confirm" }).click();
  await expect(wallet).not.toHaveURL(/create-account/);
  await wallet.waitForTimeout(2000);
  await wallet.screenshot({ path: "out/pictures/xbull-0-wallet.png" });

  const page = await context.newPage();
  await page.goto("/app");
  await page.getByRole("button", { name: "xBull", exact: true }).click();
  const total = page.locator("[data-total]");
  await approve(async () => (await total.innerText({ timeout: 500 }).catch(() => "")) === STARTS_WITH);
  await page.screenshot({ path: "out/pictures/xbull-home.png" });

  await fill(page, PAYEE, "2");
  await review(page);
  const paying = pay(page);
  await approve(async () => /Payment sent/.test(await heading(page).innerText({ timeout: 500 }).catch(() => "")));
  const { hash } = await paying;
  await page.screenshot({ path: "out/pictures/xbull-sent.png" });
  log("xbull", { version, address: keys.publicKey(), hash });
});
