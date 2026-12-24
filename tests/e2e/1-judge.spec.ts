import { expect, test } from "@playwright/test";
import { confirm, done, fill, log, openAccount, PAYEE, picture } from "./helpers";

test("a new visitor pays $5 from the landing page and opens the receipt", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text().slice(0, 300)));
  page.on("pageerror", (e) => problems.push(e.message.slice(0, 300)));

  await page.goto("/");
  await page.getByRole("link", { name: "Open app" }).first().click();
  await expect(page).toHaveURL(/\/app/);
  await picture(page, "app-0-connect");
  const opened = await openAccount(page);
  expect(opened).toBeLessThan(process.env.PRACTICE ? 200 : 20);
  await picture(page, "app-home-first");

  await fill(page, PAYEE, "5");
  await expect(page.getByText("from 5 bonds")).toBeVisible();
  await picture(page, "app-pay");
  await page.getByRole("button", { name: "Review payment" }).click();
  await expect(page.getByRole("dialog")).toContainText("Never more than");
  await expect(page.getByRole("dialog")).toContainText(PAYEE);
  await picture(page, "app-review");
  await page.getByRole("button", { name: "Close" }).click();
  const paid = await confirm(page);
  await picture(page, "app-sent");
  log("judge", { opened, ...paid });

  const link = await page.getByRole("link", { name: "View receipt" }).getAttribute("href");
  await done(page);
  await expect(page.getByText("Recent activity")).toBeVisible();
  await page.goto(link!);
  await expect(page.getByText("Completed")).toBeVisible();
  await expect(page.getByText("$5.00")).toBeVisible();
  await expect(page.getByText(PAYEE)).toBeVisible();
  await picture(page, "receipt");
  log("console", { problems });
});
