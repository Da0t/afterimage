// Makes the picture shown when the site's address is shared, and the contest
// gallery picture, from the running app. See README.md in this folder.
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [address = "http://localhost:3000", out = "."] = process.argv.slice(2);
const line = "Grandma shelled peas in this\nchair with the radio on.";

const pictures = [
  { file: "opengraph-image", width: 1200, height: 630, down: 36, scale: 1 },
  { file: "gallery", width: 1600, height: 900, down: 0, scale: 2 },
];

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
await Promise.all(
  pictures.map(async ({ file, width, height, down, scale }) => {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: scale,
    });
    await page.goto(address);
    await page.locator('.picture[data-room="ready"]').waitFor();
    const spot = page.locator(".spot", { hasText: "Grandma shelled peas" });
    // The button itself has no size. Its words do.
    await spot.locator("span").waitFor({ timeout: 20_000 });
    // Only the room, one whole memory, the name, one sentence and the credit.
    await page.addStyleTag({
      content: `
        .room > :not(.picture, .share), .spot { display: none !important; }
        .viewport, .spots { transform: translateY(${down}px); }
        .spot.chosen { display: block !important; visibility: visible !important; }
        .spot.chosen > span {
          visibility: visible !important; max-width: none; padding: 14px 22px;
          left: 0 !important; right: auto !important; transform: translateX(-50%) !important;
          bottom: 52px; border-radius: 8px; font-size: 32px; line-height: 40px; white-space: pre;
        }
        .spot.chosen::before { left: -9px; top: -9px; width: 18px; height: 18px;
          background: var(--accent); box-shadow: 0 0 0 5px rgb(11 11 12 / 0.6); }
        .spot.chosen::after { visibility: visible !important; background: #fff; inset: auto; bottom: 9px; height: 43px; width: 2px; left: -1px; }
        .share { position: absolute; z-index: 3; inset: 0; padding: 48px 56px;
          display: flex; flex-direction: column; justify-content: space-between; }
        .share b { font-size: 34px; font-weight: 600; letter-spacing: -0.01em; }
        .share div { display: flex; align-items: flex-end; justify-content: space-between; }
        .share h1 { margin: 0; font-size: 68px; line-height: 1.06; }
        .share small { font-size: 18px; color: var(--soft); }
      `,
    });
    await spot.evaluate((element, text) => {
      element.classList.add("chosen");
      element.querySelector("span").textContent = text;
      const words = document.createElement("div");
      words.className = "share";
      words.innerHTML =
        "<b>Afterimage</b><div><h1>Leave a memory<br>where it happened.</h1>" +
        "<small>Room scan by Zhou and Koltun, 2013</small></div>";
      document.querySelector(".room").append(words);
    }, line);
    // The scan sharpens for a moment after it first appears.
    await page.waitForTimeout(4000);
    await page.screenshot({
      path: join(out, `${file}.jpg`),
      quality: 88,
      scale: "device",
    });
  }),
);
await browser.close();
