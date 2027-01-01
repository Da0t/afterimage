import { expect, test, type Page } from "@playwright/test";
import {
  moreTools,
  blur,
  canvas,
  difference,
  loungeFile,
  openRoom,
  ready,
  sceneInput,
  settledFrame,
  status,
} from "./room-page";
import { photoFile, pointSceneFile, splatFile } from "./scene-files";

// Reduced motion turns camera damping off, so positions are exact.
test.use({ contextOptions: { reducedMotion: "reduce" } });
test.setTimeout(90_000);

const credit = (page: Page) => page.locator(".credit");
const inLounge = (page: Page) =>
  expect(credit(page)).toHaveText("Room scan by Zhou and Koltun, 2013");
const inFile = (page: Page) =>
  expect(page.getByLabel("Your scene")).toBeVisible();

test.beforeEach(async ({ page }) => {
  await openRoom(page);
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
  await page.unroute(loungeFile);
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
  // The other side of the argument stands beside it, one click away.
  await memories
    .getByRole("button", { name: /The yellow poster covers a hole/ })
    .click();
  await expect(memories.locator("blockquote")).toContainText("My brother");
  await expect(
    memories.getByRole("button", { name: /It was me with the broom/ }),
  ).toBeVisible();
  await page.getByLabel("Find a memory", { exact: true }).last().fill("");
  await page.keyboard.press("Escape");
  await expect(page.locator("#find")).toBeHidden();

  await memories
    .getByRole("button", { name: "Back to the whole room" })
    .click();
  await expect(memories.getByRole("heading", { level: 1 })).toBeVisible();
  await page.mouse.move(0, 0);
  await blur(page);
  expect(await difference(page, start, await settledFrame(page))).toBe("same");
});

test("goes to the memory a question asks for, only when it is clear", async ({
  page,
}) => {
  const start = await settledFrame(page);
  const memories = page.getByLabel("Room memories");
  const found = page.locator("#find .index button");
  await page.keyboard.press("/");
  const find = page.getByLabel("Find a memory", { exact: true }).last();
  const hint = page.locator("#find .hint");
  const before = await settledFrame(page);
  await find.fill("Where did grandma sit?");
  await expect(hint).toHaveText("No exact match. These share words with it.");
  await find.press("Enter");
  await expect(memories.locator("blockquote")).toContainText("Grandma shelled");
  expect((await settledFrame(page)).equals(before)).toBe(false);
  // When several fit, or none does, the view stays where it is.
  await find.fill("broom");
  await expect(found).toHaveCount(2);
  await find.press("Enter");
  await find.fill("Where did we bury the treasure?");
  await expect(hint).toContainText("No memory has these words.");
  await find.press("Enter");
  await expect(memories.locator("blockquote")).toContainText("Grandma shelled");
  await find.fill("");
  await page.keyboard.press("Escape");

  // The whole room looks as it did, however the view came back to it.
  await memories
    .getByRole("button", { name: "Back to the whole room" })
    .click();
  await page.mouse.move(0, 0);
  await blur(page);
  await expect
    .poll(async () => difference(page, start, await settledFrame(page)), {
      timeout: 20_000,
    })
    .toBe("same");
});

test("opens a local point scene and returns to the lounge", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Photo to room" }).click();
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
  // Back in the lounge the panel says nothing about scene files.
  await expect(status(page)).toHaveText("");
});

test("opens a local SPZ splat", async ({ page }) => {
  await page.getByRole("button", { name: "Photo to room" }).click();
  await sceneInput(page).setInputFiles(splatFile());
  await expect(status(page)).toHaveText("Scene opened on this device");
  await inFile(page);
});

test("rejects unusable scene files and keeps the current view", async ({
  page,
}) => {
  const reports: unknown[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/monitoring"))
      reports.push(request.postDataJSON());
  });
  await page.getByRole("button", { name: "Photo to room" }).click();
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
  // A photo is refused, which is no failure. The two broken scenes are, and
  // the reports say only that.
  const report = { code: "viewer.failed", reason: "scene-file" };
  await expect.poll(() => reports).toEqual([report, report]);

  await sceneInput(page).setInputFiles(pointSceneFile());
  await inFile(page);
  await expect(alert).toHaveCount(0);
});

test("previews and clears up to three reference photos", async ({ page }) => {
  await page.getByRole("button", { name: "Photo to room" }).click();
  await moreTools(page);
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
  await page.getByRole("button", { name: "Photo to room" }).click();
  await expect(page.locator("#scenes p[role=alert]")).toContainText(
    "WebGL is unavailable.",
  );
  await expect(canvas(page)).toHaveCount(0);
  // The memories can still be read over a still picture of the room.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Read the memories" }).click();
  await expect(page.locator("blockquote")).toContainText("Grandma shelled");
});

test("offers another try when the room cannot load", async ({ page }) => {
  await page.route(loungeFile, (route) => route.abort());
  await page.reload();
  await expect(page.locator(".room-note")).toContainText("could not load");
  await page.unroute(loungeFile);
  await page.getByRole("button", { name: "Try again" }).click();
  await ready(page);
  await expect(page.locator(".room-note")).toHaveCount(0);
});
