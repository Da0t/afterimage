import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { expect, test } from "@playwright/test";
import { canvas, settledFrame, blur } from "./room-page";
const photos = process.env.AFTERIMAGE_TEST_PHOTOS;
test("uploads real photos, builds locally, and opens the generated room without Terminal", async ({ page, context }) => {
  test.skip(!photos, "Set AFTERIMAGE_TEST_PHOTOS to a permitted local photo folder.");
  const files = readdirSync(photos!).filter((name) => /\.(jpe?g|png)$/i.test(name)).sort().map((name) => join(photos!, name));
  await page.goto("/build-room");
  console.log("Local build page loaded");
  await expect(page.getByLabel("Choose room photos")).toBeVisible();
  await page.getByLabel("Choose room photos").setInputFiles(files);
  console.log("Photos selected:", files.length);
  const single = files.length < 8;
  if (!single) {
    await page.getByLabel("Room quality", { exact: true }).selectOption("preview");
    console.log("Preview quality selected");
  } else console.log("One-photo mode: no quality choice");
  await page.getByRole("button", { name: "Build room", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Building your room", exact: true })).toBeVisible();
  const key = (await context.cookies()).find((cookie) => cookie.name === "afterimage-local-builder");
  const mine = await (await page.request.get("/api/local-build")).json();
  const id = mine.jobs[0].id;
  writeFileSync(".env.local-build-test-context", JSON.stringify({ id, cookie: key?.value }), { mode: 0o600 });
  console.log("Local build started:", id, files.length, "photos");
  try {
    await expect(page.getByRole("link", { name: "Open room", exact: true })).toBeVisible({ timeout: 40 * 60_000 });
    const result = await (await page.request.get(`/api/local-build/${id}`)).json();
    expect(result.report.summary.usedPhotos).toBeGreaterThanOrEqual(single ? 1 : 3);
    expect(result.hasSplats).toBe(true);
    console.log("Local build finished:", JSON.stringify({ photos: result.report.summary.usedPhotos, coverage: result.report.summary.verdict, splats: result.report.splat?.splats }));
    await page.getByRole("link", { name: "Open room", exact: true }).click();
    await expect(page.locator(".scene-status")).toContainText("Scene opened on this device", { timeout: 90_000 });
    await expect(canvas(page)).toHaveAttribute("data-scene", "ready");
    const before = await settledFrame(page);
    await canvas(page).focus(); await page.keyboard.press("Shift+ArrowRight"); await blur(page);
    expect((await settledFrame(page)).equals(before)).toBe(false);
    await canvas(page).focus(); await page.keyboard.press("Home"); await blur(page); await settledFrame(page);
    await canvas(page).screenshot({ path: join(homedir(), ".cache/afterimage/builds", id, "result/browser-preview.png") });
    if (process.env.AFTERIMAGE_VISIBLE_DEMO === "1") {
      console.log("Visible demo complete: the generated room is on screen.");
      await page.waitForTimeout(15_000); // Leave the finished result visible for inspection.
    }
  } catch (error) {
    await page.request.post(`/api/local-build/${id}/cancel`).catch(() => undefined);
    throw error;
  }
});
