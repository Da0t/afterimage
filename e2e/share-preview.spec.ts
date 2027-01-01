import { expect, test } from "@playwright/test";

const site = "https://afterimage-memories.vercel.app";

// Apps that preview links read the HTML only and need full addresses.
test("a shared link has a title, words and a picture", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const read = (name: string) =>
    html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1];
  expect(read("og:title")).toBe(
    "Afterimage: step back into a room from one old photo",
  );
  expect(read("og:description")).toContain("where they happened");
  expect(read("twitter:card")).toBe("summary_large_image");
  expect(read("og:image:width")).toBe("1200");
  expect(read("og:image:height")).toBe("630");

  const image = new URL(read("og:image")!);
  expect(image.origin).toBe(site);
  expect(read("twitter:image")).toBe(image.href);
  const picture = await request.get(image.pathname + image.search);
  expect(picture.status()).toBe(200);
  expect(picture.headers()["content-type"]).toBe("image/jpeg");
});

test("an invitation link keeps its own title", async ({ request }) => {
  const html = await (await request.get("/join")).text();
  expect(html).toContain(
    '<meta property="og:title" content="Join a room in Afterimage"',
  );
});
