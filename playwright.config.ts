import { defineConfig, devices } from "@playwright/test";

// Signed-out browser checks against a production build made for the run. Provider
// settings are blanked, at build time too, because the build stores some of them.
// That way a local .env.local cannot connect a test run to a real backend.
const port = Number(process.env.E2E_PORT ?? 3100);
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    launchOptions: {
      executablePath,
      // Software WebGL, so the room renders on machines without a GPU.
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "phone",
      use: { ...devices["Pixel 7"] },
      testMatch: /layout\.spec\.ts/,
    },
  ],
  webServer: {
    command: `pnpm build && pnpm start --port ${port}`,
    timeout: 180_000,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_CONVEX_URL: "",
      WORKOS_API_KEY: "",
      WORKOS_CLIENT_ID: "",
      WORKOS_COOKIE_PASSWORD: "",
      WORKOS_REDIRECT_URI: "",
      SENTRY_DSN: "",
    },
  },
});
