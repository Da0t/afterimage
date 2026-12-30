import { describe, expect, it } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { backend, viewpoint } from "./backend";

type Backend = ReturnType<typeof backend>;
const invite = (
  t: Backend,
  workspaceId: Id<"workspaces">,
  subject: string,
  role: "editor" | "viewer",
) =>
  t.run((ctx) => ctx.db.insert("memberships", { workspaceId, subject, role }));

describe("finding a room", () => {
  it("opens the shared room for an invited member, by their role", async () => {
    const t = backend();
    const owner = t.withIdentity({ subject: "owner" });
    const shared = await owner.mutation(api.memories.start, {});
    const note = { ...shared, ...viewpoint, memoryDate: "1998" };
    await owner.mutation(api.memories.save, { ...note, text: "By the window" });

    for (const role of ["editor", "viewer"] as const) {
      await invite(t, shared.workspaceId, role, role);
      const guest = t.withIdentity({ subject: role });
      const room = await guest.query(api.memories.room, {});
      expect(room).toEqual(shared);
      const notes = await guest.query(api.memories.list, room!);
      expect(notes.map((n) => n.text)).toContain("By the window");
    }

    const save = (subject: string) =>
      t
        .withIdentity({ subject })
        .mutation(api.memories.save, { ...note, text: `From ${subject}` });
    await save("editor");
    await expect(save("viewer")).rejects.toThrow("Editing permission required");
    // The owner sees what the guest added.
    expect((await owner.query(api.memories.list, shared))[0]).toMatchObject({
      text: "From editor",
      author: "editor",
    });
  });

  it("prefers a person's own room and opens another on request", async () => {
    const t = backend();
    const shared = await t
      .withIdentity({ subject: "owner" })
      .mutation(api.memories.start, {});
    await invite(t, shared.workspaceId, "guest", "editor");
    const guest = t.withIdentity({ subject: "guest" });
    const own = await guest.mutation(api.memories.start, {});
    expect(own.workspaceId).not.toBe(shared.workspaceId);
    expect(await guest.query(api.memories.room, {})).toEqual(own);
    expect(
      await guest.query(api.memories.room, { workspaceId: shared.workspaceId }),
    ).toEqual(shared);
  });

  it("gives nothing to removed members, outsiders and signed-out visitors", async () => {
    const t = backend();
    const { workspaceId } = await t
      .withIdentity({ subject: "owner" })
      .mutation(api.memories.start, {});
    const membership = await invite(t, workspaceId, "guest", "editor");
    const guest = t.withIdentity({ subject: "guest" });
    expect(await guest.query(api.memories.room, {})).not.toBeNull();
    await t.run((ctx) => ctx.db.delete("memberships", membership));
    expect(await guest.query(api.memories.room, {})).toBeNull();
    await expect(
      guest.query(api.memories.room, { workspaceId }),
    ).rejects.toThrow("Room unavailable");
    expect(await t.query(api.memories.room, {})).toBeNull();
    expect(await t.query(api.memories.room, { workspaceId })).toBeNull();
  });

  it("lets an owner, but not another editor, change someone's note", async () => {
    const t = backend();
    const owner = t.withIdentity({ subject: "owner" });
    const shared = await owner.mutation(api.memories.start, {});
    for (const name of ["first", "second"])
      await invite(t, shared.workspaceId, name, "editor");
    const memoryId = await t
      .withIdentity({ subject: "first" })
      .mutation(api.memories.save, {
        ...shared,
        ...viewpoint,
        text: "Mine",
        memoryDate: "Unknown",
      });
    await expect(
      t
        .withIdentity({ subject: "second" })
        .mutation(api.memories.remove, { memoryId }),
    ).rejects.toThrow("Editing permission required");
    await owner.mutation(api.memories.remove, { memoryId });
    expect(await owner.query(api.memories.list, shared)).toEqual([]);
  });
});
