import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { canvas, openRoom } from "./room-page";

/** Says that bright parts are close, in place of the 27 MB depth model. */
const model = Buffer.from(
  "CAcSADqVAQpJCgxwaXhlbF92YWx1ZXMSD3ByZWRpY3RlZF9kZXB0aCIKUmVkdWNlTWVhbioLCgRheGVzQAGgAQcqDwoIa2VlcGRpbXMYAKABAhIBZFoiCgxwaXhlbF92YWx1ZXMSEgoQCAESDAoCCAEKAggDCgAKAGIhCg9wcmVkaWN0ZWRfZGVwdGgSDgoMCAESCAoCCAEKAAoAQgQKABAN",
  "base64",
);
const shared = { "access-control-allow-origin": "*" };

/**
 * A small picture with a soft light in its own color. It is wide and low, and
 * the window below narrow, because both make a room of far fewer points: a full
 * one takes seconds to draw again on a machine without a graphics chip.
 */
async function picture(page: Page, name: string, color: string) {
  const data = await page.evaluate((color) => {
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 30;
    const context = canvas.getContext("2d")!;
    const light = context.createRadialGradient(60, 15, 5, 60, 15, 60);
    light.addColorStop(0, color);
    light.addColorStop(1, "#222");
    context.fillStyle = light;
    context.fillRect(0, 0, 120, 30);
    return canvas.toDataURL("image/png").split(",")[1];
  }, color);
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

const years = (page: Page) => page.locator(".years [data-id]");
const here = (page: Page) => page.locator(".years [aria-current=true]");
const title = (page: Page) =>
  page.getByLabel("Your photo as a room").getByRole("heading");
const chooser = (page: Page) => page.getByLabel("Choose photos of a room");

test.use({
  contextOptions: { reducedMotion: "reduce" },
  viewport: { width: 800, height: 600 },
});
test.setTimeout(90_000);
test.beforeEach(async ({ page }) => {
  await page.route("https://huggingface.co/**", (route) =>
    route.fulfill({ body: model, headers: shared }),
  );
  await page.route(
    "https://cdn.jsdelivr.net/npm/onnxruntime-web@**",
    (route) => {
      const name = new URL(route.request().url()).pathname.split("/").pop()!;
      return route.fulfill({
        body: readFileSync(`node_modules/onnxruntime-web/dist/${name}`),
        contentType: name.endsWith(".wasm")
          ? "application/wasm"
          : "text/javascript",
        headers: shared,
      });
    },
  );
  await openRoom(page);
  await page.getByRole("button", { name: "Photo to room" }).click();
});

test("photos of several years become rooms to slide between", async ({
  page,
}) => {
  await chooser(page).setInputFiles([
    await picture(page, "new.png", "#8cf"),
    await picture(page, "old.png", "#fa6"),
  ]);
  const build = page.getByRole("button", { name: "Build 2 rooms" });
  await page.getByLabel("When the room looked like new.png").fill("2001");
  // Without its year a photo has no place on the line.
  await build.click();
  await expect(page.locator(".photo-years input:invalid")).toHaveCount(1);
  await page
    .getByLabel("When the room looked like old.png")
    .fill("Around 1988");
  await build.click();

  await expect(title(page)).toHaveText("Around 1988", { timeout: 60_000 });
  await expect(years(page)).toHaveText(["Around 1988", "2001"]);
  await expect(page.locator("#scenes")).toBeHidden();

  const from = (await here(page).boundingBox())!;
  const to = (await years(page).last().boundingBox())!;
  await page.mouse.move(from.x + 2, from.y + 30);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y + 30, { steps: 8 });
  await page.mouse.up();
  await expect(title(page)).toHaveText("2001");
  await expect(here(page)).toHaveText("2001");
  await page.getByRole("button", { name: "Earlier room" }).click();
  await expect(title(page)).toHaveText("Around 1988");

  // The rooms stay within reach from the lounge, until they are removed.
  await page.getByRole("button", { name: "Back to the lounge" }).click();
  await expect(here(page)).toHaveText("Lounge");
  await years(page).filter({ hasText: "2001" }).click();
  // Coming from the lounge, the title waits until the room is drawn.
  await expect(title(page)).toHaveText("2001", { timeout: 60_000 });
  await page.getByRole("button", { name: "Add another year" }).click();
  await page.getByRole("button", { name: "Remove new.png" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(title(page)).toHaveCount(0);
  await expect(page.locator(".photo-years li")).toHaveCount(1);
});

test("one photo opens at once and can get its year afterwards", async ({
  page,
}) => {
  await chooser(page).setInputFiles(await picture(page, "only.png", "#8cf"));
  await expect(title(page)).toHaveText("Your photo, as a room.", {
    timeout: 60_000,
  });
  await expect(canvas(page)).toBeVisible();
  // The test picture is as dull as a faded print, and the room says so.
  await expect(page.getByLabel("Your photo as a room")).toContainText(
    "brought back faded color",
  );
  await expect(years(page)).toHaveCount(0);
  await page
    .getByLabel("When did the room look like this?")
    .fill("Summer 1998");
  await page.getByRole("button", { name: "Save the year" }).click();
  await expect(title(page)).toHaveText("Summer 1998");
});

test("a photo that cannot be read says so and can be taken out", async ({
  page,
}) => {
  await chooser(page).setInputFiles({
    name: "broken.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not a picture"),
  });
  await expect(page.locator(".photo-years").getByRole("alert")).toContainText(
    "cannot read that file",
  );
  await page.getByRole("button", { name: "Remove broken.jpg" }).click();
  await expect(page.locator(".photo-years")).toHaveCount(0);
});
