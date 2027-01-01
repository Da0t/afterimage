import { expect, test, type Page } from "@playwright/test";
import { openRoom, ready } from "./room-page";
import { splatFile } from "./scene-files";

// Nobody is signed in and there is no backend: everything stays in the browser.
test.use({ contextOptions: { reducedMotion: "reduce" } });
test.setTimeout(90_000);

const memories = (page: Page) => page.getByLabel("Room memories");
const add = (page: Page) => page.getByRole("button", { name: "Add a memory" });
async function write(page: Page, text: string, date: string) {
  await add(page).click();
  await page.getByLabel("What happened here?").fill(text);
  await page.getByLabel("When was it?").fill(date);
  await page.getByRole("button", { name: "Save here" }).click();
  await expect(memories(page).locator("blockquote")).toHaveText(text);
}

test("a memory written in the lounge survives a reload, and can be changed and deleted", async ({
  page,
}) => {
  await openRoom(page);
  await write(page, "We danced on the rug", "New Year 1999");
  await expect(memories(page).locator(".when")).toHaveText(
    "New Year 1999 Written by you, only in this browser",
  );
  await page.reload();
  await ready(page);
  await expect(memories(page)).toContainText("You made 1 memory");
  await page.getByRole("button", { name: /^New Year 1999/ }).click();

  await page.getByRole("button", { name: "Change", exact: true }).click();
  await page.getByLabel("Change this memory").fill("We danced all night");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(memories(page).locator("blockquote")).toHaveText(
    "We danced all night",
  );
  await page.reload();
  await ready(page);
  await page.getByRole("button", { name: /^New Year 1999/ }).click();
  await expect(memories(page).locator("blockquote")).toHaveText(
    "We danced all night",
  );

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(memories(page)).toContainText("are made up");
  await page.reload();
  await ready(page);
  await expect(page.getByRole("button", { name: /^New Year/ })).toHaveCount(0);
  await expect(memories(page)).toContainText("are made up");
});

/** Puts finished rooms where the app keeps them, without running the depth model. */
async function haveRooms(page: Page, dates: string[]) {
  const scene = splatFile().buffer.toString("base64");
  await page.evaluate(
    async ([scene, ...dates]) => {
      const bytes = Uint8Array.from(atob(scene), (c) => c.charCodeAt(0));
      const view = JSON.stringify({
        camera: [0, 1, 4],
        target: [0, 1, 0],
        orbit: 0.25,
      });
      const db = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open("afterimage-visitor", 1);
        request.onsuccess = () => resolve(request.result);
      });
      const work = db.transaction("rooms", "readwrite");
      dates.forEach((date, order) =>
        work.objectStore("rooms").put({
          id: `room-${order}`,
          order,
          date,
          scene: new File([bytes], "room.spz"),
          view: new File([view], "view.json"),
          made: "Depth estimated from one photo",
        }),
      );
      await new Promise((resolve) => (work.oncomplete = resolve));
      db.close();
      localStorage.setItem("afterimage:visitor-room", "room-0");
    },
    [scene, ...dates],
  );
  await page.reload();
}

/** How many rooms and memories the browser holds. */
const stored = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open("afterimage-visitor", 1);
      request.onsuccess = () => resolve(request.result);
    });
    const counts = await Promise.all(
      ["rooms", "memories"].map(
        (name) =>
          new Promise<number>((resolve) => {
            const request = db.transaction(name).objectStore(name).count();
            request.onsuccess = () => resolve(request.result);
          }),
      ),
    );
    db.close();
    return counts;
  });

test("each year has its own memories, and both come back", async ({ page }) => {
  await openRoom(page);
  await haveRooms(page, ["1988", "2001"]);
  const caption = page.getByLabel("Your photo as a room");
  await expect(caption.getByRole("heading")).toHaveText("1988");
  await write(page, "Peas on the porch", "1988");
  await page.getByRole("button", { name: "The room: 2001" }).click();
  await expect(caption.getByRole("heading")).toHaveText("2001");
  await expect(page.locator(".spot")).toHaveCount(0);
  await write(page, "The new sofa", "2001");

  // The last open year opens again, with its own memory only.
  await page.reload();
  await expect(caption.getByRole("heading")).toHaveText("2001");
  await expect(page.locator(".spot")).toHaveText("The new sofa");

  // Turning the room would move the memory off its spot.
  await page.getByRole("button", { name: "Photo to room" }).click();
  await expect(page.getByText("Where it opens")).toBeVisible();
  await expect(page.getByText("If the room is crooked")).toHaveCount(0);

  // Removing a year takes its memory along, and nothing else.
  await page.getByRole("button", { name: "Remove room.spz" }).last().click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(memories(page)).toContainText("1 room and 1 memory");
  await expect.poll(() => stored(page)).toEqual([1, 1]);
  await page.reload();
  await ready(page);
  await expect(memories(page)).toContainText("1 room and 1 memory");
});
