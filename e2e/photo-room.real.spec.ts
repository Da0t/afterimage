import { readFileSync } from "node:fs";
import { expect, test, devices, type Page } from "@playwright/test";
import { canvas as roomCanvas } from "./room-page";

// One photo to a room in the browser, with the real depth model from the
// internet. Opt in, because the first run downloads 27 MB.
const real = !!process.env.AFTERIMAGE_REAL_PHOTO_ROOM;
const recent = "test-photos/one-photo/DSCF4667.JPG",
  print = "test-photos/old-print/Family_watching_television_1958.jpg";

test.describe.configure({ mode: "serial", timeout: 240_000 });
test.skip(!real, "Set AFTERIMAGE_REAL_PHOTO_ROOM=1 to run the real model.");

async function build(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?add=photo");
  await page.getByLabel("Choose photos of a room").setInputFiles(file);
  return errors;
}
const room = (page: Page) => page.getByRole("heading", { name: "Your photo, as a room." });
const caption = (page: Page) => page.locator("section.words p").first();

test("a recent photo becomes a room and is left as it was", async ({ page }) => {
  const errors = await build(page, recent);
  await expect(room(page)).toBeVisible({ timeout: 200_000 });
  await expect(caption(page)).not.toContainText("old print");
  await expect(caption(page)).not.toContainText("small");
  expect(errors).toEqual([]);
});

test("a scanned print loses its border and says so", async ({ page }) => {
  const errors = await build(page, print);
  await expect(room(page)).toBeVisible({ timeout: 200_000 });
  await expect(caption(page)).toContainText("Looks like an old print: we trimmed the border.");
  expect(errors).toEqual([]);
});

test("a small photo still works and explains why it is soft", async ({ page }) => {
  await page.goto("/");
  // The same real photo, made small the way an old thumbnail would be.
  const small = await page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(data)).blob());
    const canvas = new OffscreenCanvas(240, 160);
    canvas.getContext("2d")!.drawImage(image, 0, 0, 240, 160);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
    return btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
  }, "data:image/jpeg;base64," + readFileSync(recent).toString("base64"));
  const errors = await build(page, { name: "small.jpg", mimeType: "image/jpeg", buffer: Buffer.from(small, "base64") });
  await expect(room(page)).toBeVisible({ timeout: 200_000 });
  await expect(caption(page)).toContainText("This photo is small");
  expect(errors).toEqual([]);
});

test("a file that is not a photo is refused in words", async ({ page }) => {
  await build(page, { name: "voice.ogg", mimeType: "audio/ogg", buffer: Buffer.from("OggS not a picture") });
  await expect(page.locator(".photo-drop [role=alert]")).toHaveText(/That isn't a photo\./);
});

test.describe("on a phone", () => {
  // A phone's screen and touch, without switching browser, which needs a new worker.
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });
  test("tilting looks around the room", async ({ page, context }) => {
    await context.grantPermissions(["accelerometer", "gyroscope"]);
    await build(page, recent);
    await expect(room(page)).toBeVisible({ timeout: 200_000 });
    const canvas = roomCanvas(page);
    await page.waitForTimeout(3000);
    const before = await canvas.screenshot();
    await page.getByRole("button", { name: "Tilt to look around" }).click();
    await expect(page.getByRole("button", { name: "Stop tilting" })).toBeVisible();
    for (const [beta, gamma] of [[45, 0], [45, 20], [55, 20]])
      await page.evaluate(([beta, gamma]) => dispatchEvent(Object.assign(new Event("deviceorientation"), { beta, gamma, alpha: 0 })), [beta, gamma]);
    await page.waitForTimeout(2000);
    expect((await canvas.screenshot()).equals(before)).toBe(false);
  });
});
