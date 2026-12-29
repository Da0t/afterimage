import { convexTest } from "convex-test";
import { it, expect } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
const modules = {
  "../convex/memories.ts": () => import("../convex/memories"),
  "../convex/_generated/server.js": () =>
    import("../convex/_generated/server.js"),
};
it("persists viewpoint and isolates rooms, roles and revoked users", async () => {
  const t = convexTest(schema, modules);
  const owner = t.withIdentity({ subject: "owner" });
  const room = await owner.mutation(api.memories.start, {});
  expect(await owner.mutation(api.memories.start, {})).toEqual(room);
  const note = {
    ...room,
    text: "Test memory",
    memoryDate: "Unknown",
    position: [0, 0, 0],
    camera: [5, 3, 6],
    target: [0, 0, 0],
  };
  await owner.mutation(api.memories.save, note);
  expect((await owner.query(api.memories.list, room))[0].camera).toEqual(
    note.camera,
  );
  await expect(t.query(api.memories.list, room)).rejects.toThrow(
    "Sign in required",
  );
  const outsider = t.withIdentity({ subject: "other" });
  await expect(outsider.query(api.memories.list, room)).rejects.toThrow(
    "Room unavailable",
  );
  const otherRoom = await outsider.mutation(api.memories.start, {});
  await expect(
    owner.mutation(api.memories.save, {
      ...note,
      versionId: otherRoom.versionId,
    }),
  ).rejects.toThrow("Room unavailable");
  const memberId = await t.run((ctx) =>
    ctx.db.insert("memberships", {
      workspaceId: room.workspaceId,
      subject: "viewer",
      role: "viewer",
    }),
  );
  const viewer = t.withIdentity({ subject: "viewer" });
  expect(await viewer.query(api.memories.list, room)).toHaveLength(1);
  await expect(viewer.mutation(api.memories.save, note)).rejects.toThrow(
    "Editing permission required",
  );
  await t.run((ctx) => ctx.db.delete("memberships", memberId));
  await expect(viewer.query(api.memories.list, room)).rejects.toThrow(
    "Room unavailable",
  );
  await expect(
    owner.mutation(api.memories.save, { ...note, camera: [1] }),
  ).rejects.toThrow("Invalid viewpoint");
  await expect(
    owner.mutation(api.memories.save, { ...note, text: "  " }),
  ).rejects.toThrow("Check the note");
});
