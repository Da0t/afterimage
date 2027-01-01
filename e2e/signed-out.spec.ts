import { expect, test } from "@playwright/test";
import { moreTools } from "./room-page";
import { checkCapture, type PhotoFacts } from "../convex/lib/capture";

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

test("photos are measured on this device and never sent", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Photo to room" }).click();
  await moreTools(page);
  await page.getByText("Check your photos").click();
  const form = page.locator(".check-photos form");
  /** Two JPEGs of one drawing at different sizes, and one of another drawing. */
  const drawn = await page.evaluate(() =>
    [
      [1200, 900, 1],
      [600, 450, 1],
      [1200, 900, 2],
    ].map(([width, height, seed]) => {
      const canvas = Object.assign(document.createElement("canvas"), {
        width,
        height,
      });
      const context = canvas.getContext("2d")!;
      for (let i = 0; i < 400; i++) {
        const at = (n: number) => Math.abs(Math.sin(i * n + seed * 40)) % 1;
        context.fillStyle = `hsl(${360 * at(1.3)} 60% ${100 * at(2.1)}%)`;
        context.fillRect(
          width * (at(3.7) * 1.1 - 0.1),
          height * (at(5.3) * 1.1 - 0.1),
          width / 8,
          height / 8,
        );
      }
      return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
    }),
  );
  await form.getByLabel("Photos of one room").setInputFiles([
    ...drawn.map((data, i) => ({
      name: `photo-${i}.jpg`,
      mimeType: "image/jpeg",
      buffer: Buffer.from(data, "base64"),
    })),
    {
      name: "phone.heic",
      mimeType: "image/heic",
      buffer: Buffer.from("not something this browser opens"),
    },
  ]);
  await form.getByLabel("When they were taken").fill("December 2026");
  const [request] = await Promise.all([
    page.waitForRequest("**/api/capture-review"),
    form.getByRole("button", { name: "Check these photos" }).click(),
  ]);
  const sent = request.postData()!;
  expect(sent.length).toBeLessThan(2000);
  const { photos } = JSON.parse(sent).capture;
  expect(photos).toMatchObject([
    { name: "photo-0.jpg", width: 1200, height: 900 },
    { name: "photo-1.jpg", width: 600, height: 450 },
    { name: "photo-2.jpg", width: 1200, height: 900 },
    { name: "phone.heic" },
  ]);
  expect(photos[3]).not.toHaveProperty("look");
  const findings = (set: PhotoFacts[]) =>
    checkCapture({ approximateDate: "2026", photos: set }).findings;
  expect(findings(photos)).toContainEqual(
    expect.objectContaining({ code: "repeats", photos: ["photo-1.jpg"] }),
  );
  await expect(form.getByRole("alert")).toHaveText(notConfigured);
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
  const connect = page.getByRole("button", { name: "Connect Google Drive" });
  // No Drive connected yet for this person.
  await page.route("**/api/cloud-connections", (route) =>
    route.fulfill({ json: { count: 0 } }),
  );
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

test("a shared-room link explains itself where there is no backend", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/view#" + "a".repeat(43));
  await expect(page.getByText("Shared rooms open on the Afterimage site that made the link.")).toBeVisible();
  expect(errors).toEqual([]);
});
