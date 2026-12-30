import { expect, test } from "@playwright/test";

for (const path of ["/", "/connections"])
  test(`${path} fits the screen width`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    if (path === "/") {
      await expect(page.getByLabel(/^Room viewer\./)).toBeVisible();
      await page.getByText("Open a scene").click();
      await page.getByText("Navigation", { exact: true }).click();
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
