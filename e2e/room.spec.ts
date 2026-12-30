import { expect, test, type Page } from "@playwright/test";
import { photoFile, pointSceneFile, splatFile } from "./scene-files";

const canvas = (page: Page) => page.getByLabel(/^Room viewer\./);
const sceneInput = (page: Page) => page.getByLabel("Choose a scene file");
const status = (page: Page) => page.locator(".scene-status");

/** Remove the focus outline, which would otherwise show up in comparisons. */
const blur = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement).blur());

// Reduced motion turns camera damping off, so positions are exact.
test.use({ contextOptions: { reducedMotion: "reduce" } });

/** Wait until two frames in a row match. */
async function settledFrame(page: Page) {
  let previous = await canvas(page).screenshot();
  await expect
    .poll(
      async () => {
        const next = await canvas(page).screenshot();
        const settled = next.equals(previous);
        previous = next;
        return settled;
      },
      { intervals: [100], timeout: 10_000 },
    )
    .toBe(true);
  return previous;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(canvas(page)).toBeVisible();
});

test("opens the synthetic room without credentials or script errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.reload();
  await expect(canvas(page)).toBeVisible();
  await expect(page.locator(".place")).toHaveText("Living room");
  await expect(page.locator(".credit")).toContainText("A model, not a scan");
  // Signing in cannot work without a backend, so nothing should offer it.
  await expect(page.locator('a[href="/sign-in"]')).toHaveCount(0);
  await settledFrame(page);
  expect(errors).toEqual([]);
});

test("moves with the keyboard and a drag, and resets", async ({ page }) => {
  const start = await settledFrame(page);
  await canvas(page).focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowRight");
  await blur(page);
  expect((await settledFrame(page)).equals(start)).toBe(false);
  await canvas(page).focus();
  await page.keyboard.press("Home");
  await blur(page);
  expect((await settledFrame(page)).equals(start)).toBe(true);

  // Empty floor, clear of the labels.
  const box = (await canvas(page).boundingBox())!;
  const x = box.x + box.width * 0.35,
    y = box.y + box.height * 0.85;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 120, y + 20, { steps: 5 });
  await page.mouse.up();
  expect((await settledFrame(page)).equals(start)).toBe(false);
  await page.getByRole("button", { name: "Reset view" }).click();
  await page.mouse.move(0, 0);
  await blur(page);
  expect((await settledFrame(page)).equals(start)).toBe(true);
});

test("double click on the floor changes the view", async ({ page }) => {
  const start = await settledFrame(page);
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.dblclick(
    box.x + box.width * 0.35,
    box.y + box.height * 0.85,
  );
  await blur(page);
  expect((await settledFrame(page)).equals(start)).toBe(false);
});

test("walks to example memories from the room and from the list", async ({
  page,
}) => {
  const start = await settledFrame(page);
  const memories = page.getByLabel("Room memories");
  await page.locator(".spots").getByText("Grandma shelled").click();
  await expect(memories.locator("blockquote")).toContainText("Nobody else");
  await expect(memories.locator(".when")).toHaveText(
    "Around 1994 Example memory",
  );
  expect((await settledFrame(page)).equals(start)).toBe(false);

  await memories.getByRole("button", { name: "Next memory" }).click();
  await expect(memories.locator("blockquote")).toContainText("The tree always");
  await memories.getByRole("button", { name: /^2003/ }).click();
  await expect(memories.locator("blockquote")).toContainText("door frame");
  await expect(
    memories.getByRole("button", { name: "Next memory" }),
  ).toHaveCount(0);

  await memories
    .getByRole("button", { name: "Back to the whole room" })
    .click();
  await expect(memories.getByRole("heading", { level: 1 })).toBeVisible();
  await page.mouse.move(0, 0);
  await blur(page);
  expect((await settledFrame(page)).equals(start)).toBe(true);
});

test("opens a local point scene and returns to the study", async ({ page }) => {
  await page.getByRole("button", { name: "Open a scene" }).click();
  await sceneInput(page).setInputFiles(pointSceneFile());
  await expect(status(page)).toHaveText(
    "9 of 11 photos registered. Sparse point reconstruction.",
  );
  await expect(page.locator(".spot")).toHaveCount(0);
  await expect(page.locator(".place")).toHaveText("Your scene");
  await expect(page.locator(".credit")).toContainText(
    "Measured points, nothing filled in",
  );
  await page.getByRole("button", { name: "Return to the model room" }).click();
  await expect(page.locator(".place")).toHaveText("Living room");
  await expect(status(page)).toHaveText("No scene file selected");
});

test("opens a local SPZ splat", async ({ page }) => {
  await page.getByRole("button", { name: "Open a scene" }).click();
  await sceneInput(page).setInputFiles(splatFile());
  await expect(status(page)).toHaveText("Scene opened on this device");
  await expect(page.locator(".place")).toHaveText("Your scene");
});

test("rejects unusable scene files and keeps the current view", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Open a scene" }).click();
  const alert = page.locator(".tools p[role=alert]");
  await sceneInput(page).setInputFiles(photoFile("room.png"));
  await expect(alert).toHaveText("Choose an SPZ or room JSON scene file.");

  for (const name of ["broken.room.json", "broken.spz"]) {
    await sceneInput(page).setInputFiles({
      name,
      mimeType: "application/octet-stream",
      buffer: Buffer.from("not a scene"),
    });
    await expect(alert).toContainText("Could not decode this scene.");
    await expect(status(page)).toHaveText(
      "Scene load failed; previous view preserved.",
    );
    await expect(page.locator(".place")).toHaveText("Living room");
  }

  await sceneInput(page).setInputFiles(pointSceneFile());
  await expect(page.locator(".place")).toHaveText("Your scene");
  await expect(alert).toHaveCount(0);
});

test("previews and clears up to three reference photos", async ({ page }) => {
  await page.getByRole("button", { name: "Open a scene" }).click();
  const photos = page.getByLabel("Reference photos");
  await photos.setInputFiles(["a.png", "b.png"].map(photoFile));
  await expect(page.locator(".reference-photos img")).toHaveCount(2);
  await photos.setInputFiles(
    ["a.png", "b.png", "c.png", "d.png"].map(photoFile),
  );
  await expect(page.locator(".tools p[role=alert]")).toHaveText(
    "Choose up to 3 JPG or PNG photos, each under 10 MB.",
  );
  await expect(page.locator(".reference-photos img")).toHaveCount(2);
  await page.getByRole("button", { name: "Clear reference photos" }).click();
  await expect(page.locator(".reference-photos")).toHaveCount(0);
});

test("explains when WebGL is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  await expect(page.locator(".picture p[role=alert]")).toContainText(
    "WebGL is unavailable.",
  );
  await page.getByRole("button", { name: "Open a scene" }).click();
  await expect(page.locator(".tools p[role=alert]")).toContainText(
    "WebGL is unavailable.",
  );
  await expect(canvas(page)).toHaveCount(0);
});
