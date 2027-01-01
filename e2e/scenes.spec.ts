import { expect, test, type Page } from "@playwright/test";
import {
  blur,
  canvas,
  difference,
  openRoom,
  ready,
  sceneInput,
  settledFrame,
  status,
} from "./room-page";
import { pointSceneFile, splatFile, turnedRoom } from "./scene-files";

test.use({ contextOptions: { reducedMotion: "reduce" } });
test.setTimeout(90_000);

const panel = (page: Page) => page.locator("#scenes");
const button = (page: Page, name: string) =>
  panel(page).getByRole("button", { name, exact: true });

async function open(
  page: Page,
  files: Parameters<ReturnType<typeof sceneInput>["setInputFiles"]>[0],
) {
  if (await panel(page).isHidden())
    await page.getByRole("button", { name: "Photo to room" }).click();
  await sceneInput(page).setInputFiles(files);
  await expect(page.getByLabel("Your scene")).toBeVisible();
  await expect(status(page)).not.toContainText("Loading");
}
/** The frame with nothing hovered or focused. */
async function frame(page: Page) {
  await page.mouse.move(0, 0);
  await blur(page);
  return settledFrame(page);
}
/** A point in the clear upper part of the picture, beside the panel. */
async function inPicture(page: Page, x = 0.5, y = 0.35) {
  const box = (await canvas(page).boundingBox())!;
  return [box.x + box.width * x, box.y + box.height * y] as const;
}
/** What this device remembers about how the file stands. */
const kept = (page: Page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) =>
      name.startsWith("afterimage:view:"),
    );
    return key
      ? (JSON.parse(localStorage.getItem(key)!) as {
          transform: number[];
          startView: { camera: number[]; target: number[] };
        })
      : null;
  });
/** Where the file's own up direction points now. */
async function up(page: Page) {
  const { transform } = (await kept(page))!;
  const y = transform.slice(4, 7);
  const length = Math.hypot(...y);
  return y.map((n) => n / length);
}
/** How far the room leans, given how the file was turned, in degrees. */
async function lean(page: Page, axis: "x" | "z", degrees: number) {
  const { transform: m } = (await kept(page))!;
  const angle = (degrees * Math.PI) / 180;
  const [x, y, z] =
    axis === "x"
      ? [0, Math.cos(angle), Math.sin(angle)]
      : [-Math.sin(angle), Math.cos(angle), 0];
  const height = m[1] * x + m[5] * y + m[9] * z;
  return (Math.acos(Math.min(1, height)) * 180) / Math.PI;
}

test.beforeEach(({ page }) => openRoom(page));

for (const [kind, file] of [
  ["splat", splatFile()],
  ["point", pointSceneFile()],
] as const)
  test(`picks a spot in a ${kind} scene, saves the view and returns to it`, async ({
    page,
  }) => {
    await open(page, file);
    const first = await frame(page);
    await page.mouse.dblclick(...(await inPicture(page, 0.4)));
    const chosen = await frame(page);
    expect(chosen.equals(first)).toBe(false);
    await button(page, "Open on this view").click();
    await expect(panel(page).getByText("It will open here.")).toBeVisible();

    await canvas(page).focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Shift+ArrowLeft");
    expect((await frame(page)).equals(chosen)).toBe(false);
    await page.getByRole("button", { name: "Reset view" }).click();
    expect((await frame(page)).equals(chosen)).toBe(true);

    // The same file opens there again on this device, after a reload too.
    await page.reload();
    await ready(page);
    await open(page, file);
    expect((await frame(page)).equals(chosen)).toBe(true);
  });

test("opens a leaning and an upside down scan upright", async ({ page }) => {
  for (const [axis, degrees] of [
    ["x", 14],
    ["z", 180],
  ] as const) {
    await page.evaluate(() => localStorage.clear());
    await open(page, turnedRoom(axis, degrees));
    await button(page, "Open on this view").click();
    expect(await lean(page, axis, degrees)).toBeLessThan(2);
  }
});

test("levels a scan lying on its side from one click on the floor", async ({
  page,
}) => {
  await open(page, turnedRoom("z", 90));
  const crooked = await frame(page);
  await button(page, "Level the floor").click();
  await expect(page.locator(".leveling")).toContainText("Click the floor");
  await page.keyboard.press("Escape");
  await expect(page.locator(".leveling")).toHaveCount(0);
  await expect(panel(page)).toBeVisible();

  // The floor stands upright here, bare between the chairs and the table.
  await button(page, "Level the floor").click();
  await page.mouse.click(...(await inPicture(page, 0.62)));
  await expect(page.locator(".leveling")).toHaveCount(0);
  expect(await lean(page, "z", 90)).toBeLessThan(2);
  await button(page, "Undo").click();
  expect((await frame(page)).equals(crooked)).toBe(true);
});

test("turns a scan over by hand", async ({ page }) => {
  await open(page, pointSceneFile());
  await button(page, "Turn upside down").click();
  expect((await up(page))[1]).toBeCloseTo(-1);
  await button(page, "Undo").click();
  expect((await up(page))[1]).toBeCloseTo(1);
  await expect(button(page, "Undo")).toHaveCount(0);
});

test("takes the starting view that comes with a scene", async ({ page }) => {
  const view = { camera: [1, 1.5, 4], target: [0.5, 1, 0] };
  const viewFile = {
    name: "view.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(view)),
  };
  await page.getByRole("button", { name: "Photo to room" }).click();
  await sceneInput(page).setInputFiles(viewFile);
  await expect(panel(page).getByRole("alert")).toHaveText(
    "Open the scene first, then its view file.",
  );
  await open(page, [splatFile(), viewFile]);
  await expect(panel(page).getByRole("alert")).toHaveCount(0);
  const together = await frame(page);

  // One after the other gives the same picture.
  await button(page, "Back to the lounge").click();
  await open(page, splatFile("other.spz"));
  expect((await frame(page)).equals(together)).toBe(false);
  await sceneInput(page).setInputFiles(viewFile);
  await expect.poll(() => kept(page)).toMatchObject({ startView: view });
  expect((await frame(page)).equals(together)).toBe(true);
});

test("walks on while a key is held, and stops at the walls", async ({
  page,
}) => {
  await canvas(page).focus();
  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(1000);
  const early = await canvas(page).screenshot();
  await page.waitForTimeout(1000);
  const farther = await canvas(page).screenshot();
  expect(farther.equals(early)).toBe(false);
  // It slides along the wall into the corner, and stays there.
  let last = farther;
  await expect
    .poll(
      async () => {
        const next = await canvas(page).screenshot();
        const stopped = next.equals(last);
        last = next;
        return stopped;
      },
      { intervals: [1000], timeout: 45_000 },
    )
    .toBe(true);
  await page.keyboard.up("ArrowUp");
});

// Temporary: repeated to catch a failure seen only on GitHub.
for (let run = 0; run < 60; run++)
test(`brings the scene back when the browser drops the graphics ${run}`, async ({
  page,
}) => {
  await open(page, splatFile());
  const before = await frame(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await canvas(page).evaluate((element) =>
    (element as HTMLCanvasElement)
      .getContext("webgl2")!
      .getExtension("WEBGL_lose_context")!
      .loseContext(),
  );
  // A new canvas takes the place of the lost one.
  let last = "";
  try {
    await expect
      .poll(async () => (last = await difference(page, before, await frame(page))), { timeout: 30_000 })
      .toBe("same");
  } catch (error) {
    const state = await page.evaluate(() => ({
      text: document.body.innerText.replace(/\s+/g, " ").slice(0, 300),
      alerts: [...document.querySelectorAll("[role=alert]")].map((e) => e.textContent),
      room: document.querySelector(".picture")?.getAttribute("data-room"),
      canvases: [...document.querySelectorAll("canvas")].map((c) => [c.width, c.height, c.dataset.scene, c.getContext("webgl2")?.isContextLost()]),
    }));
    console.log(`CAUGHT ${run}: ${last} | ${JSON.stringify(state)} | ${errors.join(" ; ")}`);
    throw error;
  }
  await expect(page.getByLabel("Your scene")).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe("by touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("a double tap faces a spot and a pinch moves closer", async ({
    page,
  }) => {
    const start = await settledFrame(page);
    const touch = await page.context().newCDPSession(page);
    const send = (
      type: "touchStart" | "touchMove" | "touchEnd",
      points: [number, number][],
    ) =>
      touch.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      });
    // Beside the labels, on the floor.
    const at: [number, number] = [330, 420];
    // Sent together, because each answer waits for a slow frame.
    await Promise.all([
      send("touchStart", [at]),
      send("touchEnd", []),
      send("touchStart", [at]),
      send("touchEnd", []),
    ]);
    const faced = await settledFrame(page);
    expect(faced.equals(start)).toBe(false);

    await send("touchStart", [
      [180, 330],
      [220, 330],
    ]);
    for (let i = 1; i <= 6; i++)
      await send("touchMove", [
        [180 - i * 12, 330],
        [220 + i * 12, 330],
      ]);
    await send("touchEnd", []);
    expect((await settledFrame(page)).equals(faced)).toBe(false);
    await expect(page.locator(".spot[aria-pressed=true]")).toHaveCount(0);
  });
});
