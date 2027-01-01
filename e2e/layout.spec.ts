import { expect, test } from "@playwright/test";

for (const path of ["/", "/connections", "/join"])
  test(`${path} fits the screen width`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    if (path === "/") {
      await expect(page.getByLabel(/^Room viewer\./)).toBeVisible();
      const help = page.getByText("How to move");
      if (await help.isVisible()) await help.click();
      await page.getByRole("button", { name: "Photo to room" }).click();
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    // The panel scrolls by itself, so the page would not show words it cuts off.
    for (const panel of await page.locator(".panel:visible").all())
      expect(
        await panel.evaluate((box) => box.scrollWidth - box.clientWidth),
      ).toBeLessThanOrEqual(0);
  });
