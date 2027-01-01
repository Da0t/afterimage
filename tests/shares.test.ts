import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { backend, viewpoint } from "./backend";

const TOKEN = "a".repeat(43),
  sha256 = (token: string) => createHash("sha256").update(token).digest("hex");

async function room() {
  const t = backend();
  const owner = t.withIdentity({ subject: "owner" });
  const { workspaceId, versionId } = await owner.mutation(api.memories.start, {});
  await owner.mutation(api.memories.save, {
    workspaceId,
    versionId,
    ...viewpoint,
    text: "Dad read the paper here every Sunday.",
    memoryDate: "1994",
  });
  return { t, owner, workspaceId, versionId };
}

it("opens a room read-only from a link, with no sign-in and no names", async () => {
  const { t, owner, workspaceId, versionId } = await room();
  await owner.mutation(api.shares.create, { workspaceId, versionId, tokenHash: sha256(TOKEN) });
  const seen = (await t.query(api.shares.open, { token: TOKEN }))!;
  expect(seen.memories).toHaveLength(1);
  expect(seen.memories[0].text).toBe("Dad read the paper here every Sunday.");
  expect(Object.keys(seen.memories[0])).not.toContain("author");
  expect(JSON.stringify(seen)).not.toContain("owner");
});

it("refuses wrong and turned-off links alike", async () => {
  const { t, owner, workspaceId, versionId } = await room();
  const linkId = await owner.mutation(api.shares.create, { workspaceId, versionId, tokenHash: sha256(TOKEN) });
  expect(await t.query(api.shares.open, { token: "b".repeat(43) })).toBeNull();
  await owner.mutation(api.shares.revoke, { workspaceId, linkId });
  expect(await t.query(api.shares.open, { token: TOKEN })).toBeNull();
  expect(await owner.query(api.shares.list, { workspaceId, versionId })).toEqual([]);
});

it("lets only the owner make links", async () => {
  const { t, workspaceId, versionId } = await room();
  await expect(
    t.withIdentity({ subject: "stranger" }).mutation(api.shares.create, { workspaceId, versionId, tokenHash: sha256(TOKEN) }),
  ).rejects.toThrow();
  await expect(t.mutation(api.shares.create, { workspaceId, versionId, tokenHash: sha256(TOKEN) })).rejects.toThrow();
});

// The one-photo room the live site shows as its example, built by the app.
import { readFileSync } from "node:fs";
import { sha256 as fileHash } from "../convex/lib/files";
const realRoom = new Uint8Array(readFileSync("public/rooms/living-room.spz"));
const photoView = JSON.parse(readFileSync("public/rooms/living-room.view.json", "utf8"));
const identityMatrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

async function keptPhotoRoom() {
  const { t, owner, workspaceId } = await room();
  const params = new URLSearchParams({
    workspaceId,
    kind: "scene",
    sizeBytes: String(realRoom.byteLength),
    sha256: await fileHash(realRoom),
  });
  const uploaded = await owner.fetch(`/assets?${params}`, { method: "POST", body: realRoom });
  expect(uploaded.status).toBe(200);
  const { assetId } = (await uploaded.json()) as { assetId: Id<"assets"> };
  const versionId = await owner.mutation(api.worlds.addVersion, {
    workspaceId,
    sceneAssetId: assetId,
    photoAssetIds: [],
    approximateDate: "1958",
    startView: photoView,
    transform: identityMatrix,
  });
  return { t, owner, workspaceId, versionId: versionId as Id<"worldVersions"> };
}

it("keeps a one-photo room with its turning limit and shares the real file", async () => {
  const { t, owner, workspaceId, versionId } = await keptPhotoRoom();
  const kept = (await owner.query(api.worlds.versions, { workspaceId })).find((v) => v._id === versionId)!;
  expect(kept.startView?.orbit).toBe(photoView.orbit);

  await owner.mutation(api.shares.create, { workspaceId, versionId, tokenHash: sha256(TOKEN) });
  const seen = (await t.query(api.shares.open, { token: TOKEN }))!;
  expect(seen.scene?.contentType).toBeTruthy();
  expect(seen.startView?.orbit).toBe(photoView.orbit);

  const file = await t.fetch("/shared", { method: "POST", body: TOKEN });
  expect(file.status).toBe(200);
  expect(new Uint8Array(await file.arrayBuffer())).toEqual(realRoom);
  expect((await t.fetch("/shared", { method: "POST", body: "c".repeat(43) })).status).toBe(404);
  expect((await t.fetch("/shared", { method: "POST", body: "" })).status).toBe(404);
});

it("stops sending the file once the link is turned off", async () => {
  const { t, owner, workspaceId, versionId } = await keptPhotoRoom();
  const linkId = await owner.mutation(api.shares.create, { workspaceId, versionId, tokenHash: sha256(TOKEN) });
  await owner.mutation(api.shares.revoke, { workspaceId, linkId });
  expect((await t.fetch("/shared", { method: "POST", body: TOKEN })).status).toBe(404);
});

it("refuses a turning limit outside the allowed range", async () => {
  const { owner, workspaceId, versionId } = await keptPhotoRoom();
  for (const orbit of [0, 10])
    await expect(
      owner.mutation(api.worlds.arrange, {
        workspaceId,
        versionId,
        startView: { ...photoView, orbit },
        transform: identityMatrix,
      }),
    ).rejects.toThrow("Invalid viewpoint");
});

it("never lets an editor make or list links", async () => {
  const { t, workspaceId, versionId } = await room();
  await t.run((ctx) => ctx.db.insert("memberships", { workspaceId, subject: "editor", role: "editor" }));
  const editor = t.withIdentity({ subject: "editor" });
  await expect(editor.mutation(api.shares.create, { workspaceId, versionId, tokenHash: sha256(TOKEN) })).rejects.toThrow("Owner permission required");
  await expect(editor.query(api.shares.list, { workspaceId, versionId })).rejects.toThrow("Owner permission required");
});

it("caps links per room version and refuses a malformed hash", async () => {
  const { owner, workspaceId, versionId } = await room();
  await expect(owner.mutation(api.shares.create, { workspaceId, versionId, tokenHash: "nothex" })).rejects.toThrow("Invalid link");
  for (let i = 0; i < 5; i++)
    await owner.mutation(api.shares.create, { workspaceId, versionId, tokenHash: sha256(TOKEN + i) });
  await expect(owner.mutation(api.shares.create, { workspaceId, versionId, tokenHash: sha256(TOKEN + 9) })).rejects.toThrow("5 links");
});
