import { expect, test } from "@playwright/test";

test("guides a local build and shows an honest report without uploading it", async ({ page }) => {
  await page.goto("/build-room/manual");
  await expect(page.getByRole("heading", { name: "Build a room from photos" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy build command" })).toBeDisabled();
  await page.getByLabel("Photo folder", { exact: true }).fill("/Users/example/My photos");
  await page.getByLabel("New output folder").fill("/Users/example/Desktop/New room");
  await expect(page.getByLabel("Build command")).toContainText("'/Users/example/My photos'");
  await page.getByLabel("Train for more detail").check();
  await expect(page.getByLabel("Build command")).toContainText("--splat-steps 7000");
  const uploads: string[] = [];
  page.on("request", (request) => {
    if (["POST", "PUT"].includes(request.method())) uploads.push(request.url());
  });
  await page.getByLabel("Choose reconstruction report").setInputFiles({
    name: "report.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      summary: { usedPhotos: 1, totalPhotos: 2, verdict: "partial", advice: ["More overlap"], directionsPhotographedPercent: 33 },
      photos: [{ photo: "one.jpg", used: true }, { photo: "two.jpg", used: false, reason: "Blank wall" }],
      splat: { status: "ready", detail: "Stopped at the six-minute limit.", steps: 1000, splats: 2000 },
    })),
  });
  await expect(page.getByRole("heading", { name: "1 of 2 photos placed" })).toBeVisible();
  await expect(page.getByLabel("Reconstruction result")).toContainText("Coverage: partial");
  await expect(page.getByLabel("Reconstruction result")).toContainText("not a percentage of room surfaces");
  await expect(page.getByLabel("Reconstruction result")).toContainText("six-minute limit");
  await page.getByText("Photos not placed", { exact: true }).click();
  await expect(page.getByLabel("Reconstruction result")).toContainText("two.jpg: Blank wall");
  expect(uploads).toEqual([]);
});
test("rejects malformed reports and does not overflow a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/build-room/manual");
  await page.getByLabel("Photo folder", { exact: true }).fill("/photos");
  await page.getByLabel("New output folder").fill("/photos");
  await expect(page.locator(".build-room [role=alert]")).toContainText("new output folder");
  await page.getByLabel("New output folder").fill("/Users/example/Desktop/a-very-long-output-folder-name");
  await page.getByLabel("Choose reconstruction report").setInputFiles({
    name: "report.json", mimeType: "application/json", buffer: Buffer.from('{"summary":null}'),
  });
  await expect(page.locator(".build-room [role=alert]")).toContainText("Choose the report.json");
  await page.getByLabel("Choose reconstruction report").setInputFiles({
    name: "report.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({
      summary: { usedPhotos: 0, totalPhotos: 1, verdict: "weak", advice: [] },
      photos: [{ photo: "blank.jpg", used: false, reason: "No visible detail" }],
    })),
  });
  await expect(page.getByRole("region", { name: "Reconstruction result" })).toContainText("No scene was reconstructed");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
