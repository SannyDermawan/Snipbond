import { expect, test } from "@playwright/test";
import { confirm, done, fill, newEvm, newSolana, openAccount, PAYEE, picture, review } from "./helpers";

/** Takes the app pictures used on the landing page and in the README. The names are examples. */
test("photographs the app after a few real payments", async ({ browser }) => {
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  await openAccount(page);
  const base = newEvm();
  const solana = newSolana();
  await page.evaluate(
    ([a, b, c]) =>
      localStorage.setItem(
        "snipbond.contacts",
        JSON.stringify([
          { name: "Maya", address: a },
          { name: "Sam", address: b, network: "Base" },
          { name: "Ana", address: c },
        ]),
      ),
    [PAYEE, base, solana],
  );
  await page.reload();
  await fill(page, PAYEE, "4", ["TESOURO", "USDY"]);
  await confirm(page);
  await done(page);
  await fill(page, base, "2", ["TESOURO", "USDY"]);
  await confirm(page);
  await done(page);
  await fill(page, solana, "3", ["TESOURO", "USDY"]);
  await confirm(page);
  await done(page);
  await expect(page.getByText("past 30 days")).toBeVisible();
  await expect(page.getByText("Recent activity")).toBeVisible();
  await page.waitForTimeout(1500);
  await picture(page, "photo-home");
  await fill(page, PAYEE, "5");
  await expect(page.getByText("from 5 bonds")).toBeVisible();
  await page.mouse.click(5, 850);
  await picture(page, "photo-pay");
  await review(page);
  await page.waitForTimeout(500);
  await page.getByRole("dialog").screenshot({ path: "out/pictures/photo-review.png" });
  await page.getByRole("button", { name: "Confirm and pay" }).click();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("Payment sent");
  await page.getByRole("dialog").screenshot({ path: "out/pictures/photo-sent.png" });
  await page.close();
});
