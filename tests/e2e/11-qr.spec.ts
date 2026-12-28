import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import { create, toBuffer } from "qrcode";
import { createAccount, done, giveBack, goesTo, heading, leave, log, newSolana, pay, PAYEE, picture, review, test } from "./helpers";

/** A film of one QR code, which the browser shows as if it were the camera. */
function film(text: string) {
  const [W, H, SCALE] = [640, 480, 8];
  const { size, data } = create(text).modules;
  const light = Buffer.alloc(W * H, 235);
  const [left, top] = [(W - size * SCALE) >> 1, (H - size * SCALE) >> 1];
  for (let y = 0; y < size * SCALE; y++)
    for (let x = 0; x < size * SCALE; x++)
      if (data[Math.floor(y / SCALE) * size + Math.floor(x / SCALE)]) light[(top + y) * W + left + x] = 16;
  const grey = Buffer.alloc((W * H) / 2, 128);
  const path = join(mkdtempSync(join(tmpdir(), "film-")), "qr.y4m");
  const frame = [Buffer.from("FRAME\n"), light, grey];
  writeFileSync(path, Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F15:1 Ip A1:1 C420jpeg\n`), ...frame, ...frame]));
  return path;
}
test.use({
  launchOptions: { args: ["--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${film(PAYEE)}`] },
});
test.describe.configure({ mode: "serial" });

let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await createAccount(page);
});
test.afterAll(() => leave(page));

const start = async () => {
  await page.goto("/app#home");
  await expect(page.locator("[data-total]")).toBeVisible();
  await page.goto("/app#pay");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pay");
};
const png = async (text: string) => ({ name: "qr.png", mimeType: "image/png", buffer: await toBuffer(text, { width: 600 }) });
const upload = async (what: string, text: string) => page.getByLabel(`Picture of the QR code for the ${what}`).setInputFiles(await png(text));
const address = "wallet address";

test("a camera that is not allowed says so and offers the picture", async () => {
  await start();
  // A browser without a window never answers the question, so the answer a blocked camera gives is put in here.
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Permission denied", "NotAllowedError");
    };
  });
  await page.getByRole("button", { name: "Scan QR" }).tap();
  await expect(page.getByText(/^The camera is blocked for this page/)).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Upload QR image" })).toBeVisible();
  await page.waitForTimeout(600);
  await picture(page, "qr-blocked");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a picture of a QR code fills in the address, on every network", async () => {
  await start();
  await picture(page, "qr-phone");
  await upload(address, PAYEE);
  await goesTo(page, PAYEE);

  const solana = newSolana();
  await start();
  await upload(address, solana);
  await goesTo(page, solana);

  const evm = "0x" + "ab12".repeat(10);
  await start();
  await upload(address, evm);
  await goesTo(page, evm);
  await expect(page.getByText("Which one do they use?")).toBeVisible();

  await start();
  await upload(address, `ethereum:${evm}@8453`);
  await goesTo(page, evm);
  await expect(page.getByRole("button", { name: "Base", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("a Stellar payment link brings the amount and the memo", async () => {
  await start();
  await upload(address, `web+stellar:pay?destination=${PAYEE}&amount=3.5&asset_code=USDC&memo=12345&memo_type=MEMO_ID`);
  await goesTo(page, PAYEE);
  await expect(page.getByLabel("How much?")).toHaveValue("3.50");
  await expect(page.getByLabel("Memo", { exact: true })).toHaveValue("12345");
});

test("the memo has a QR code of its own", async () => {
  // Any open Stellar account but our test wallet, which is never an exchange.
  const exchange = "GC3CW7EDYRTWQ635VDIGY6S4ZUF5L6TQ7AA4MWS7LEQDBLUSZXV7UPS4";
  await start();
  await upload(address, exchange);
  await page.getByRole("button", { name: /Add the memo/ }).tap();
  await upload("memo", PAYEE);
  await expect(page.getByText(/^This QR code holds no memo/)).toBeVisible();
  await picture(page, "qr-memo");
  await upload("memo", "101523478");
  await expect(page.getByLabel("Memo", { exact: true })).toHaveValue("101523478");
  await goesTo(page, exchange);
});

test("a wrong code or picture changes nothing", async () => {
  await start();
  await upload(address, "https://example.com");
  await expect(page.getByText("This QR code holds no wallet address we can pay.")).toBeVisible();
  await page.getByLabel(`Picture of the QR code for the ${address}`).setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await page.screenshot() });
  await expect(page.getByText("We found no QR code in that picture.")).toBeVisible();
  await expect(page.getByLabel("Who are you paying?")).toHaveValue("");
  // Typing and pasting work as before.
  await page.getByLabel("Who are you paying?").fill(PAYEE);
  await goesTo(page, PAYEE);
});

test("the camera reads a code, and the payment goes through", async () => {
  await page.evaluate(() => Reflect.deleteProperty(navigator.mediaDevices, "getUserMedia"));
  await page.context().grantPermissions(["camera"]);
  await start();
  await page.getByRole("button", { name: "Scan QR" }).tap();
  await page.waitForTimeout(4000);
  log("camera", {
    dialog: await page.getByRole("dialog").allInnerTexts(),
    asks: await page.evaluate(() =>
      Promise.race([
        navigator.mediaDevices.getUserMedia({ video: true }).then(
          (s) => s.getTracks().map((t) => t.label),
          (e) => String(e),
        ),
        new Promise((r) => setTimeout(() => r("no answer"), 5000)),
      ]),
    ),
    has: await page.evaluate(async () => (await navigator.mediaDevices.enumerateDevices()).map((d) => d.kind)),
  });
  await picture(page, "qr-camera");
  await goesTo(page, PAYEE);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "$1", exact: true }).tap();
  await review(page);
  const { hash } = await pay(page);
  await expect(heading(page)).toHaveText("Payment sent");
  log("qr", { hash });
  await done(page);
  await giveBack(page);
});

test("a computer has the same buttons", async () => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/app#home");
  await expect(page.getByRole("button", { name: "Upload QR image" })).toBeVisible();
  await picture(page, "qr-desk-home");
  await page.goto("/app#pay");
  await expect(page.getByRole("button", { name: "Scan QR" })).toBeVisible();
  await picture(page, "qr-desk-pay");
});
