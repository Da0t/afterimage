import { readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { expect, test } from "@playwright/test";
import { canvas, settledFrame } from "./room-page";

test("renders the actual refined local room", async ({ page, context }) => {
  test.skip(process.env.AFTERIMAGE_TEST_QUALITY !== "1", "Opt-in real refinement check.");
  const saved = JSON.parse(readFileSync(".env.local-build-refine-context", "utf8"));
  await context.addCookies([{ name: "afterimage-local-builder", value: saved.cookie, domain: "localhost", path: "/api/local-build", httpOnly: true, sameSite: "Strict" }]);
  await page.goto(`/?build=${saved.id}`);
  await expect(page.locator(".scene-status")).toContainText("Scene opened on this device", { timeout: 90_000 });
  await expect(canvas(page)).toHaveAttribute("data-scene", "ready");
  await settledFrame(page);
  await canvas(page).screenshot({ path: join(homedir(), ".cache/afterimage/builds", saved.id, "result/browser-preview.png") });
});
