import { expect, test } from "@playwright/test";

const notConfigured = "Sign-in is not configured yet.";

test("the Connections page says why it is empty", async ({ page }) => {
  await page.goto("/connections");
  await expect(
    page.getByRole("heading", { name: "Connections" }),
  ).toBeVisible();
  await expect(page.locator("main p[role=alert]")).toContainText(notConfigured);
  // Sign-in cannot work here, so nothing should send people to it.
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
  await page.getByRole("link", { name: "Back to room" }).click();
  await expect(page.getByLabel(/^Room viewer\./)).toBeVisible();
});

test("the capture review says why it cannot run", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Open a scene").click();
  await page.getByText("Prepare a capture").click();
  await page.getByLabel("Date group").fill("December 2026");
  await page.getByRole("button", { name: "Review capture plan" }).click();
  await expect(page.locator(".capture-guide p[role=status]")).toHaveText(
    notConfigured,
  );
});

test("every server route answers clearly without credentials", async ({
  request,
}) => {
  for (const path of [
    "/api/connections",
    "/api/cloud-connections",
    "/sign-in",
    "/auth/callback",
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(503);
    expect(await response.text(), path).toContain(notConfigured);
  }
});
