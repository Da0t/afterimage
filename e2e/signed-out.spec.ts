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
  await page.getByRole("link", { name: "Back to the room" }).click();
  await expect(page.getByLabel(/^Room viewer\./)).toBeVisible();
});

test("an invitation link says why it cannot open", async ({ page }) => {
  await page.goto("/join#some-token");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Invitations do not work on this copy of Afterimage.",
  );
  await expect(page.locator("main")).toContainText(notConfigured);
  await expect(page.locator('a[href^="/sign-in"]')).toHaveCount(0);
  await page.getByRole("link", { name: "Go to Afterimage" }).click();
  await expect(page.getByLabel(/^Room viewer\./)).toBeVisible();
});

test("the capture review says why it cannot run", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open a scene" }).click();
  await page.getByText("Check your photo plan").click();
  await page.getByLabel("When they were taken").fill("December 2026");
  await page.getByRole("button", { name: "Check my plan" }).click();
  await expect(page.locator(".capture-review p[role=status]")).toHaveText(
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

test("the Connections page offers a photo source once Composio is ready", async ({
  page,
}) => {
  const services = (enabled: boolean) => [
    {
      name: "Composio",
      purpose: "Photos",
      keys: ["COMPOSIO_API_KEY"],
      stage: "Wired",
      signup: "https://example.com",
      configured: true,
      enabled,
    },
  ];
  const connect = page.getByRole("button", { name: "Connect photo source" });
  await page.route("**/api/connections", (route) =>
    route.fulfill({ json: services(false) }),
  );
  await page.goto("/connections");
  await expect(page.getByRole("cell", { name: "Wired" })).toBeVisible();
  await expect(connect).toHaveCount(0);

  await page.route("**/api/connections", (route) =>
    route.fulfill({ json: services(true) }),
  );
  await page.route("**/api/cloud-connections/connect", (route) =>
    route.fulfill({ status: 503, json: { error: "Not set up yet." } }),
  );
  await page.reload();
  await connect.click();
  await expect(page.locator("main p[role=alert]")).toHaveText(
    "Not set up yet.",
  );
  await page.route("**/api/cloud-connections/connect", (route) =>
    route.fulfill({ json: { url: "/?connected" } }),
  );
  await connect.click();
  await expect(page).toHaveURL(/\?connected$/);
});
