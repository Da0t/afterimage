import { expect, test, type Page } from "@playwright/test";
import { photoFile, pointSceneFile, splatFile, thinRoom } from "./scene-files";

const canvas = (page: Page) => page.getByLabel(/^Room viewer\./);
const sceneInput = (page: Page) => page.getByLabel("Choose a scene file");
const status = (page: Page) => page.locator(".scene-status");

/** Remove the focus outline, which would otherwise show up in comparisons. */
const blur = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement).blur());

// Reduced motion turns camera damping off, so positions are exact.
test.use({ contextOptions: { reducedMotion: "reduce" } });
test.setTimeout(90_000);
const room = "**/rooms/lounge.spz";
const thin = thinRoom();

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
      { intervals: [100], timeout: 20_000 },
    )
    .toBe(true);
  return previous;
}

/** The room is loaded, sorted and drawn. */
const ready = (page: Page) =>
  expect(page.locator(".picture")).toHaveAttribute("data-room", "ready", {
    timeout: 60_000,
  });
const credit = (page: Page) => page.locator(".credit");
const inLounge = (page: Page) =>
  expect(credit(page)).toHaveText("Room scan by Zhou and Koltun, 2013");
const inFile = (page: Page) =>
  expect(page.getByLabel("Your scene")).toBeVisible();

test.beforeEach(async ({ page }) => {
  await page.route(room, (route) => route.fulfill({ body: thin }));
  await page.goto("/");
  await expect(canvas(page)).toBeVisible();
  await ready(page);
});

test("opens the full room scan without credentials or script errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  // Only this test draws every splat, which takes a while without a GPU.
  await page.unroute(room);
  await page.reload();
  await ready(page);
  await inLounge(page);
  // Signing in cannot work without a backend, so nothing should offer it.
  await expect(page.locator('a[href="/sign-in"]')).toHaveCount(0);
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
  const x = box.x + box.width * 0.75,
    y = box.y + box.height * 0.66;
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
    box.x + box.width * 0.75,
    box.y + box.height * 0.66,
  );
  await blur(page);
  expect((await settledFrame(page)).equals(start)).toBe(false);
});

test("goes to example memories from the room, the years and the list", async ({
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
  await expect(memories.locator("blockquote")).toContainText("Homework on");
  await page.getByRole("button", { name: /^Spring 2008/ }).click();
  await expect(memories.locator("blockquote")).toContainText("This plant");
  await expect(
    memories.getByRole("button", { name: "Next memory" }),
  ).toHaveCount(0);

  await page.keyboard.press("/");
  await page.getByLabel("Find a memory", { exact: true }).last().fill("2001");
  const found = page.locator("#find .index button");
  await expect(found).toHaveCount(2);
  await expect(page.locator(".spot")).toHaveCount(2);
  await found.last().click();
  await expect(memories.locator("blockquote")).toContainText("It was me");
  await page.getByLabel("Find a memory", { exact: true }).last().fill("");
  await page.keyboard.press("Escape");
  await expect(page.locator("#find")).toBeHidden();

  await memories
    .getByRole("button", { name: "Back to the whole room" })
    .click();
  await expect(memories.getByRole("heading", { level: 1 })).toBeVisible();
  await page.mouse.move(0, 0);
  await blur(page);
  expect((await settledFrame(page)).equals(start)).toBe(true);
});

test("opens a local point scene and returns to the lounge", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Open a scene" }).click();
  await sceneInput(page).setInputFiles(pointSceneFile());
  await expect(status(page)).toHaveText(
    "9 of 11 photos registered. Sparse point reconstruction.",
  );
  await expect(page.locator(".spot")).toHaveCount(0);
  await inFile(page);
  // The credit belongs to the lounge scan, not to someone's own file.
  await expect(credit(page)).toHaveCount(0);
  await page
    .locator(".panel:visible")
    .getByRole("button", { name: "Back to the lounge" })
    .click();
  await inLounge(page);
  await expect(status(page)).toHaveText("No scene file selected");
});

test("opens a local SPZ splat", async ({ page }) => {
  await page.getByRole("button", { name: "Open a scene" }).click();
  await sceneInput(page).setInputFiles(splatFile());
  await expect(status(page)).toHaveText("Scene opened on this device");
  await inFile(page);
});

test("rejects unusable scene files and keeps the current view", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Open a scene" }).click();
  const alert = page.locator("#scenes p[role=alert]");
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
    await inLounge(page);
  }

  await sceneInput(page).setInputFiles(pointSceneFile());
  await inFile(page);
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
  await expect(page.locator("#scenes p[role=alert]")).toHaveText(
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
  await expect(page.locator(".room-note[role=alert]")).toContainText(
    "WebGL is unavailable.",
  );
  await page.getByRole("button", { name: "Open a scene" }).click();
  await expect(page.locator("#scenes p[role=alert]")).toContainText(
    "WebGL is unavailable.",
  );
  await expect(canvas(page)).toHaveCount(0);
  // The memories can still be read over a still picture of the room.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Go to the first memory" }).click();
  await expect(page.locator("blockquote")).toContainText("Grandma shelled");
});

test("offers another try when the room cannot load", async ({ page }) => {
  await page.route(room, (route) => route.abort());
  await page.reload();
  await expect(page.locator(".room-note")).toContainText("could not load");
  await page.unroute(room);
  await page.getByRole("button", { name: "Try again" }).click();
  await ready(page);
  await expect(page.locator(".room-note")).toHaveCount(0);
});
