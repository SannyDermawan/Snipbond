import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, type BrowserContext, type Page } from "@playwright/test";
import { generateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english";
import { heading, log, owes, pay, PAYEE, fill, review, STARTS_WITH, test } from "./helpers";
import { firstAccount } from "../give-back";

/**
 * The real Varial extension, as its makers published it, with a wallet made for this run.
 * Only this file downloads it, and only while testing.
 */
const VERSION = "5.53.1";
const SHA256 = "fd6567de460e438989f5ea780cba8a37317347a47cacb930727015d797cef68f";
const PASSWORD = "Only-4-this-test!";

async function extension() {
  const dir = join(tmpdir(), "varial-" + VERSION);
  if (existsSync(join(dir, "manifest.json"))) return dir;
  const r = await fetch(`https://github.com/stellar/freighter/releases/download/${VERSION}/build-${VERSION}.zip`);
  const zip = Buffer.from(await r.arrayBuffer());
  expect(createHash("sha256").update(zip).digest("hex")).toBe(SHA256);
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + ".zip", zip);
  execFileSync("unzip", ["-qo", dir + ".zip", "-d", dir]);
  return dir;
}

let context: BrowserContext;
let shots = 0;
let home: string;
test.beforeAll(async ({ baseURL }) => {
  const dir = await extension();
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

/** Runs `ask`, then presses `button` in the window the wallet opens. */
async function approve(route: string, button: string, ask?: () => Promise<unknown>) {
  await ask?.();
  let win: Page | undefined;
  await expect
    .poll(() => (win = context.pages().find((p) => p.url().includes(route))) !== undefined, { timeout: 60_000 })
    .toBe(true);
  const yes = win!.getByTestId(button);
  const warning = win!.getByRole("button", { name: "Got it" });
  await expect(yes.or(warning).first()).toBeVisible();
  await win!.screenshot({ path: `out/pictures/varial-${++shots}-${button}.png` });
  if (await warning.isVisible()) {
    log("varial warned", { text: await win!.locator("body").innerText() });
    await warning.click();
  }
  await yes.click();
}

test("the real Varial connects, gets its bonds after one approval, and pays", async () => {
  const wallet = await context.newPage();
  await wallet.goto(home + "#/welcome");
  await wallet.getByRole("button", { name: "Import wallet" }).click();
  await wallet.getByTestId("account-creator-password-input").fill(PASSWORD);
  await wallet.getByTestId("account-creator-confirm-password-input").fill(PASSWORD);
  await wallet.getByTestId("account-creator-termsOfUse-input").check({ force: true });
  await wallet.getByTestId("account-creator-submit").click();
  const words = generateMnemonic(wordlist);
  const keys = owes(firstAccount(words));
  for (const [i, word] of words.split(" ").entries())
    await wallet.locator(`input[name="MnemonicPhrase-${i + 1}"]`).fill(word);
  await wallet.getByRole("button", { name: "Import", exact: true }).click();
  const stored = () =>
    wallet.evaluate(async () => {
      const { chrome } = globalThis as unknown as { chrome: { storage: { local: { get(k: string): Promise<Record<string, string>> } } } };
      return (await chrome.storage.local.get("lastUsedAccount")).lastUsedAccount ?? "";
    });
  await expect.poll(stored, { timeout: 60_000 }).toMatch(/^G[A-Z2-7]{55}$/);
  const address = await stored();
  expect(address).toBe(keys.publicKey());

  // A new Varial is on the real network. The app says so before it asks for anything.
  const page = await context.newPage();
  await page.goto("/app");
  const connect = page.getByRole("button", { name: "Varial", exact: true });
  await connect.click();
  await expect(page.getByText(/^Varial is set to another network\./)).toBeVisible();
  await page.screenshot({ path: "out/pictures/varial-0-network.png" });

  // The steps in that message, followed one by one.
  await wallet.goto(home + "#/settings");
  await wallet.getByTestId("settings-network-link").click();
  await wallet.getByTestId("network-settings-select").selectOption({ label: "Test Net" });
  await wallet.waitForTimeout(1500);

  await approve("#/grant-access", "grant-access-connect-button", () => connect.click());
  await approve("#/sign-transaction", "sign-transaction-sign");
  await expect(page.locator("[data-total]")).toHaveText(STARTS_WITH, { timeout: 90_000 });
  await page.screenshot({ path: "out/pictures/varial-1-home.png" });

  await fill(page, PAYEE, "2");
  await review(page);
  const paying = pay(page);
  await approve("#/sign-transaction", "sign-transaction-sign");
  const { hash } = await paying;
  await expect(heading(page)).toHaveText("Payment sent");
  await page.screenshot({ path: "out/pictures/varial-2-sent.png" });
  log("varial", { address, hash });
});
