import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { blur, canvas, openRoom, ready, sceneInput, settledFrame, status } from "./room-page";

// Opt-in local acceptance check: photos and generated scenes never enter Git.
const directory = process.env.AFTERIMAGE_RECONSTRUCTION_OUTPUT;
for (const filename of ["room.room.json", "room.spz"]) {
  test(`opens an actual local reconstruction: ${filename}`, async ({ page }, testInfo) => {
    test.skip(!directory, "Set AFTERIMAGE_RECONSTRUCTION_OUTPUT to a local reconstruction directory.");
    const file = join(directory!, filename);
    expect(existsSync(file), `Reconstruction did not produce ${filename}`).toBe(true);
    test.setTimeout(90_000);
    const failures: string[] = [];
    page.on("pageerror", (error) => failures.push(error.message));
    await openRoom(page);
    await page.getByRole("button", { name: "Photo to room" }).click();
    const view = join(directory!, "view.json");
    await sceneInput(page).setInputFiles(existsSync(view) ? [file, view] : file);
    await expect(page.getByLabel("Your scene")).toBeVisible();
    await expect(status(page)).toHaveText(filename.endsWith(".json")
      ? /\d+ of \d+ photos registered\. Sparse point reconstruction\./
      : "Scene opened on this device");
    await ready(page);
    await expect(canvas(page)).toHaveAttribute("data-scene", "ready");
    await settledFrame(page);
    await expect(canvas(page)).toBeVisible();
    // The measured scene must respond to camera movement, not just decode.
    const initial = await settledFrame(page);
    await canvas(page).focus();
    await page.keyboard.press("Shift+ArrowRight");
    await blur(page);
    expect((await settledFrame(page)).equals(initial)).toBe(false);
    await canvas(page).focus();
    await page.keyboard.press("Home");
    await blur(page);
    await settledFrame(page);
    await expect(page.locator("#scenes p[role=alert]")).toHaveCount(0);
    await testInfo.attach(filename + ".png", {
      body: await canvas(page).screenshot({ path: join(directory!, filename + ".viewer.png") }),
      contentType: "image/png",
    });
    expect(failures).toEqual([]);
  });
}
