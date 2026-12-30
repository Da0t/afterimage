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
