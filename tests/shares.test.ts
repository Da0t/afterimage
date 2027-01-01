import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { api } from "../convex/_generated/api";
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
