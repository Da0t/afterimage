import { defineConfig, devices } from "@playwright/test";
import { join } from "node:path";
import { homedir } from "node:os";
const visible = process.env.AFTERIMAGE_VISIBLE_DEMO === "1";

// Opt-in acceptance against the existing local development app. Never starts a cloud worker.
export default defineConfig({
  testDir: "./e2e", testMatch: /local-(build|quality)\.real\.spec\.ts/,
  timeout: 45 * 60_000, workers: 1, reporter: "list",
  outputDir: visible ? join(homedir(), "Desktop/Afterimage Live Demo") : "./test-results/local-build",
  use: { headless: !visible, video: visible ? { mode: "on", size: { width: 1280, height: 720 } } : "off", actionTimeout: 30_000, navigationTimeout: 30_000, baseURL: "http://localhost:3000", ...devices["Desktop Chrome"],
    launchOptions: { args: visible || process.env.AFTERIMAGE_NATIVE_GRAPHICS === "1" ? [] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } },
});
