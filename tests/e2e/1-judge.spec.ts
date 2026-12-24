import { expect } from "@playwright/test";
import { addMix, createAccount, done, fill, giveBack, goesTo, heading, log, newStellar, notNow, onStellar, pay, PAYEE, picture, review, test } from "./helpers";

test("a new visitor starts from nothing, gets test bonds and pays $5", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text().slice(0, 300)));
  page.on("pageerror", (e) => problems.push(e.message.slice(0, 300)));

  await page.goto("/");
  await page.getByRole("link", { name: "Open app" }).first().click();
  await expect(page).toHaveURL(/\/app/);
  await picture(page, "app-0-connect");
  const opened = await createAccount(page);
  expect(opened).toBeLessThan(process.env.PRACTICE ? 200 : 25);
  await picture(page, "app-home-empty");
  const added = await addMix(page);
  await picture(page, "app-added");
  await page.getByRole("button", { name: "Pay someone" }).last().click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pay");

  // Nobody to pay? The app offers our own wallet.
  await page.getByLabel("How much do they get?").fill("5");
  await page.getByRole("button", { name: /Use our test wallet/ }).click();
  await goesTo(page, PAYEE);
  await picture(page, "app-pay");
  await review(page);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("never more than");
  await expect(dialog).toContainText(PAYEE);
  await expect(dialog).toContainText("US government bonds");
  await picture(page, "app-review");
  const paid = await pay(page);
  await expect(dialog).toContainText("received 5.00 USDC");
  await picture(page, "app-sent");
  log("judge", { opened, added, ...paid });
  await done(page);
  await expect(page.getByRole("heading", { name: "Latest" })).toBeVisible();

  await page.goto("/r/" + paid.hash);
  await expect(page.getByText("Completed")).toBeVisible();
  await expect(page.getByText("$5.00")).toBeVisible();
  await expect(page.getByText(PAYEE)).toBeVisible();
  await picture(page, "receipt");
  log("console", { problems });
  await giveBack(page);
});

test("pays a wallet nobody ever opened, and one that never accepted USDC", async ({ page }) => {
  await createAccount(page);
  await addMix(page);
  await notNow(page);
  const dialog = page.getByRole("dialog");

  const fresh = newStellar().publicKey();
  expect(await onStellar(fresh)).toBeNull();
  await fill(page, fresh, "1");
  await expect(page.getByText(/This wallet is new on Stellar/)).toBeVisible();
  await picture(page, "app-pay-new-wallet");

  // Saying no keeps what was typed and sells nothing.
  await review(page);
  await expect(heading(page)).toHaveText("Send XLM instead of USDC?");
  await expect(dialog).toContainText("This wallet is new on Stellar");
  await expect(dialog).toContainText("A first XLM deposit makes it active.");
  await expect(dialog).toContainText("You still pay $1.00 from your bonds, they get about $1.00 in XLM, and their wallet becomes active.");
  await picture(page, "app-agree-xlm");
  await dialog.getByRole("button", { name: "Go back" }).click();
  await expect(dialog).toHaveCount(0);
  await goesTo(page, fresh);
  await expect(page.getByLabel("How much do they get?")).toHaveValue("1.00");
  await review(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(await onStellar(fresh)).toBeNull();

  await review(page);
  await dialog.getByRole("button", { name: "Send XLM" }).click();
  await expect(heading(page)).toHaveText("Check and pay");
  const first = await pay(page);
  await expect(dialog).toContainText(/received [\d.]+ XLM, worth about \$1\.00/);
  await expect(dialog).not.toContainText("USDC on Stellar");
  await picture(page, "app-sent-xlm");
  const arrived = await onStellar(fresh);
  expect(arrived!.xlm).toBeGreaterThan(1);
  expect(arrived!.usdc).toBeUndefined();
  log("never opened", { to: fresh, ...first, arrived: arrived!.xlm });
  await done(page);

  const open = newStellar().publicKey();
  await fetch("https://friendbot.stellar.org?addr=" + open);
  const before = (await onStellar(open))!.xlm;
  await fill(page, open, "1");
  await review(page);
  await expect(dialog).toContainText("This wallet hasn't turned on USDC");
  await expect(dialog).not.toContainText("new on Stellar");
  await dialog.getByRole("button", { name: "Send XLM" }).click();
  const second = await pay(page);
  const gained = (await onStellar(open))!.xlm - before;
  expect(gained).toBeGreaterThan(1);
  log("no USDC yet", { to: open, ...second, arrived: Number(gained.toFixed(7)) });
  await done(page);

  // The records say XLM too.
  await page.goto("/app#activity");
  await expect(page.getByText(/XLM on Stellar/)).toHaveCount(2);
  await page.goto("/r/" + first.hash);
  await expect(page.getByText(/paid in XLM on Stellar testnet/)).toBeVisible();
  await expect(page.getByText(fresh)).toBeVisible();
  await giveBack(page);
});
