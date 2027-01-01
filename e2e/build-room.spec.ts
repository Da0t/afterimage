import { expect, test } from "@playwright/test";
const ID = "10000000-0000-4000-8000-000000000001";
const files = Array.from({ length: 8 }, (_, i) => ({ name: `photo-${i}.jpg`, mimeType: "image/jpeg", buffer: Buffer.from("jpg") }));
const job = (status = "running") => ({
  id: ID, status, quality: "preview", created: Date.now(), photoCount: 8, uploaded: 8,
  files: files.map((f) => ({ name: f.name, size: f.buffer.length })),
  progress: { stage: "comparing photos", pairsDone: 10, pairsTotal: 28 }, hasSplats: status === "ready",
  report: status === "ready" ? { summary: { usedPhotos: 7, totalPhotos: 8, verdict: "partial", advice: ["Add the opposite side."] },
    photos: files.map((f, i) => ({ photo: f.name, used: i < 7, reason: "Too little overlap" })),
    splat: { status: "ready", detail: "Checkpoint kept at the time limit.", splats: 12000 } } : null,
});
test("uploads photos, reports progress, and offers the completed room", async ({ page }) => {
  let reads = 0; const uploads: string[] = [];
  await page.route("**/api/local-build**", async (route) => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (path === "/api/local-build") return route.fulfill({ json: request.method() === "POST" ? { id: ID } : { available: true, jobs: [] } });
    if (path.includes("/photos/")) { uploads.push(path); return route.fulfill({ status: 204 }); }
    if (path.endsWith("/start")) return route.fulfill({ json: job() });
    return route.fulfill({ json: ++reads > 1 ? job("ready") : job("uploading") });
  });
  await page.goto("/build-room");
  await page.getByLabel("Choose room photos").setInputFiles(files);
  await page.getByLabel("Room quality", { exact: true }).selectOption("preview");
  await page.getByRole("button", { name: "Build room", exact: true }).click();
  await expect(page.getByRole("link", { name: "Open room", exact: true })).toHaveAttribute("href", "/?build=" + ID, { timeout: 10_000 });
  expect(uploads).toHaveLength(8);
  await expect(page.getByRole("region", { name: "Build coverage" })).toContainText("7 of 8 photos placed");
  await expect(page.getByRole("region", { name: "Build coverage" })).toContainText("Coverage: partial");
  await expect(page.getByRole("button", { name: "Improve room quality" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy build command" })).toHaveCount(0);
});
test("restores a running build after reload and sends cancellation", async ({ page }) => {
  let cancelled = false;
  await page.addInitScript((id) => localStorage.setItem("afterimage:local-build", id), ID);
  await page.route("**/api/local-build**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/cancel")) cancelled = true;
    return route.fulfill({ json: path === "/api/local-build" ? { available: true, jobs: [job()] } : job(cancelled ? "cancelled" : "running") });
  });
  await page.goto("/build-room");
  await expect(page.getByRole("heading", { name: "Building your room" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel build" }).click();
  await expect(page.getByRole("heading", { name: "Build cancelled" })).toBeVisible();
  expect(cancelled).toBe(true);
});
test("does not offer cloud execution when the local worker is unavailable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/local-build", (route) => route.fulfill({ json: { available: false, reason: "Local processing is unavailable in this copy." } }));
  await page.goto("/build-room");
  await expect(page.getByText("Local processing is unavailable in this copy.")).toBeVisible();
  await expect(page.getByLabel("Choose room photos")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
