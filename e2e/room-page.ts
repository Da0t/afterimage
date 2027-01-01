import { expect, type Page } from "@playwright/test";
import { thinRoom } from "./scene-files";

/** The files the tests open are small, and so is the built-in room they start in. */
const thin = thinRoom();
export const loungeFile = "**/rooms/lounge.spz";

export const canvas = (page: Page) => page.getByLabel(/^Room viewer\./);
export const sceneInput = (page: Page) =>
  page.getByLabel("Choose a scene file");
export const status = (page: Page) => page.locator(".scene-status");

/** Remove the focus outline, which would otherwise show up in comparisons. */
export const blur = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement).blur());

/** Wait until two frames in a row match. */
export async function settledFrame(page: Page) {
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
export const ready = (page: Page) =>
  expect(page.locator(".picture")).toHaveAttribute("data-room", "ready", {
    timeout: 60_000,
  });

export async function openRoom(page: Page) {
  await page.route(loungeFile, (route) => route.fulfill({ body: thin }));
  await page.goto("/");
  await expect(canvas(page)).toBeVisible();
  await ready(page);
}

/**
 * "same", or how two frames differ, so a failure on GitHub explains itself. A
 * pixel counts when one of its colors, 0 to 255, is off by more than `allowed`.
 */
export async function difference(
  page: Page,
  first: Buffer,
  second: Buffer,
  allowed = 0,
) {
  if (first.equals(second)) return "same";
  return await page.evaluate(
    async ({ sources, allowed }) => {
      const [a, b] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image();
          image.src = `data:image/png;base64,${source}`;
          await image.decode();
          const { width, height } = image;
          const context = new OffscreenCanvas(width, height).getContext("2d")!;
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, width, height);
        }),
      );
      if (a.width !== b.width || a.height !== b.height)
        return `${a.width}x${a.height} became ${b.width}x${b.height}`;
      let count = 0,
        most = 0;
      const box = [Infinity, Infinity, 0, 0];
      for (let i = 0; i < a.data.length; i += 4) {
        const by = Math.max(
          ...[0, 1, 2].map((c) => Math.abs(a.data[i + c] - b.data[i + c])),
        );
        if (by <= allowed) continue;
        const x = (i / 4) % a.width,
          y = Math.floor(i / 4 / a.width);
        count++;
        most = Math.max(most, by);
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
      }
      if (!count) return "same";
      return `${count} pixels differ by up to ${most}, within ${box.join(" ")}`;
    },
    {
      sources: [first, second].map((frame) => frame.toString("base64")),
      allowed,
    },
  );
}

/** Opens the folded tools under the photo picker: scene files, reference photos and photo checks. */
export const moreTools = async (page: Page) => {
  const more = page.locator("details.more-tools");
  if (!(await more.evaluate((element) => (element as HTMLDetailsElement).open)))
    await page.locator("details.more-tools > summary").click();
};
