import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { LIFETIME_MS } from "../convex/invitations";
import { backend, viewpoint } from "./backend";

const sha256 = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** An owner named Rosa with one room, and a way to hand out links to it. */
async function family() {
  const t = backend();
  const as = (subject: string) => t.withIdentity({ subject });
  const owner = as("owner");
  const room = await owner.mutation(api.memories.start, {});
  const { workspaceId } = room;
  await owner.mutation(api.members.rename, { name: "Rosa" });
  await owner.mutation(api.workspaces.rename, { workspaceId, name: "Lounge" });
  const link = async (token: string, role: "editor" | "viewer" = "editor") =>
    (
      await owner.mutation(api.invitations.create, {
        workspaceId,
        role,
        tokenHash: sha256(token),
      })
    ).invitationId;
  const join = (subject: string, token: string, name = subject) =>
    as(subject).mutation(api.invitations.accept, { token, name });
  const people = async (subject = "owner") =>
    await as(subject).query(api.members.list, { workspaceId });
  const membershipOf = async (name: string) =>
    (await people()).find((person) => person.name === name)!.membershipId;
  const write = (subject: string, text: string) =>
    as(subject).mutation(api.memories.save, {
      ...room,
      ...viewpoint,
      text,
      memoryDate: "1998",
    });
  return {
    t,
    as,
    owner,
    room,
    workspaceId,
    link,
    join,
    people,
    membershipOf,
    write,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("invitation links", () => {
  it("lets one person in, with the role and the name they were given", async () => {
    const { as, t, link, join, workspaceId, people } = await family();
    await link("for-ana", "viewer");
    // The page reads the link before anyone signs in.
    expect(
      await t.query(api.invitations.preview, { token: "for-ana" }),
    ).toEqual({
      status: "open",
      roomName: "Lounge",
      invitedBy: "Rosa",
      role: "viewer",
    });
    expect(await join("ana", "for-ana", "  Ana   Maria ")).toBe(workspaceId);
    expect(await people("ana")).toMatchObject([
      { name: "Rosa", role: "owner", you: false },
      { name: "Ana Maria", role: "viewer", you: true },
    ]);
    expect(
      await as("ana").query(api.invitations.preview, { token: "for-ana" }),
    ).toMatchObject({ status: "member", workspaceId });
  });

  it("stores no token, only its hash", async () => {
    const { t, link, owner, workspaceId } = await family();
    await link("very-secret");
    const rows = await t.run((ctx) => ctx.db.query("invitations").collect());
    expect(JSON.stringify(rows)).not.toContain("very-secret");
    expect(rows[0].tokenHash).toBe(sha256("very-secret"));
    const listed = await owner.query(api.invitations.list, { workspaceId });
    expect(JSON.stringify(listed)).not.toContain(rows[0].tokenHash);
    // A token sent where its hash belongs is refused, not stored.
    await expect(
      owner.mutation(api.invitations.create, {
        workspaceId,
        role: "editor",
        tokenHash: "very-secret",
      }),
    ).rejects.toThrow("Could not make this link");
    await expect(link("very-secret")).rejects.toThrow(
      "Could not make this link",
    );
  });

  it("refuses a link that was already used", async () => {
    const { t, link, join, people } = await family();
    await link("once");
    await join("ana", "once");
    await expect(join("ben", "once")).rejects.toThrow("already used");
    expect(await t.query(api.invitations.preview, { token: "once" })).toEqual({
      status: "used",
    });
    expect(await people()).toHaveLength(2);
  });

  it("gives a link to only one of two people who press join together", async () => {
    const { link, join, people } = await family();
    await link("race");
    const results = await Promise.allSettled([
      join("ana", "race"),
      join("ben", "race"),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(await people()).toHaveLength(2);
  });

  it("refuses a cancelled link and names nobody", async () => {
    const { t, owner, link, join, workspaceId } = await family();
    const invitationId = await link("cancelled");
    await owner.mutation(api.invitations.revoke, { invitationId });
    await expect(join("ana", "cancelled")).rejects.toThrow("was cancelled");
    expect(
      await t.query(api.invitations.preview, { token: "cancelled" }),
    ).toEqual({ status: "revoked" });
    expect(await owner.query(api.invitations.list, { workspaceId })).toEqual(
      [],
    );
  });

  it("refuses an expired link, also before the timer marks it", async () => {
    const { t, owner, link, join, workspaceId } = await family();
    await link("late");
    // Move the clock without running anything that is scheduled. The simulated
    // backend's clock can be some milliseconds ahead of this one.
    vi.setSystemTime(Date.now() + LIFETIME_MS + 1000);
    await expect(join("ana", "late")).rejects.toThrow("has expired");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.query(api.invitations.preview, { token: "late" })).toEqual({
      status: "expired",
    });
    expect(await owner.query(api.invitations.list, { workspaceId })).toEqual(
      [],
    );
  });

  it("does not mark a used link as expired", async () => {
    const { t, link, join } = await family();
    await link("used");
    await join("ana", "used");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.query(api.invitations.preview, { token: "used" })).toEqual({
      status: "used",
    });
  });

  it("refuses unknown links and people who are not signed in", async () => {
    const { t, link, join } = await family();
    await link("real");
    await expect(join("ana", "made-up")).rejects.toThrow("never existed");
    expect(
      await t.query(api.invitations.preview, { token: "made-up" }),
    ).toEqual({ status: "unknown" });
    await expect(
      t.mutation(api.invitations.accept, { token: "real", name: "Ana" }),
    ).rejects.toThrow("Sign in required");
  });

  it("does not use up a link when a member opens it", async () => {
    const { link, join, owner, workspaceId, people } = await family();
    await link("shared", "viewer");
    // The owner tries their own link, and stays the owner.
    expect(await join("owner", "shared", "Someone else")).toBe(workspaceId);
    expect(await people()).toMatchObject([{ name: "Rosa", role: "owner" }]);
    expect(
      await owner.query(api.invitations.list, { workspaceId }),
    ).toHaveLength(1);
    await join("ana", "shared");
    expect(await people()).toHaveLength(2);
  });

  it("needs a name, and keeps the link when there is none", async () => {
    const { link, join } = await family();
    await link("named");
    for (const name of ["  ", "x".repeat(61)])
      await expect(join("ana", "named", name)).rejects.toThrow("Choose a name");
    await join("ana", "named", "Ana");
  });

  it("limits unused links, and frees a place when one is cancelled", async () => {
    const { owner, link } = await family();
    const first = await link("link-0");
    for (let i = 1; i < 20; i++) await link(`link-${i}`);
    await expect(link("one-more")).rejects.toThrow("20 unused links");
    await owner.mutation(api.invitations.revoke, { invitationId: first });
    await link("one-more");
  });
});

describe("managing people", () => {
  it("lets only the owner invite, cancel, change, remove and rename", async () => {
    const { as, t, owner, link, join, membershipOf, workspaceId } =
      await family();
    await link("a");
    await link("b", "viewer");
    const open = await link("c");
    await join("ana", "a");
    await join("ben", "b");
    const membershipId = await membershipOf("ben");
    const attempts = (subject: string) => {
      const person = as(subject);
      return [
        person.mutation(api.invitations.create, {
          workspaceId,
          role: "editor",
          tokenHash: sha256("mine"),
        }),
        person.query(api.invitations.list, { workspaceId }),
        person.mutation(api.invitations.revoke, { invitationId: open }),
        person.mutation(api.members.changeRole, {
          membershipId,
          role: "editor",
        }),
        person.mutation(api.members.remove, { membershipId }),
        person.mutation(api.workspaces.rename, { workspaceId, name: "Mine" }),
      ];
    };
    for (const attempt of [...attempts("ana"), ...attempts("ben")])
      await expect(attempt).rejects.toThrow("Owner permission required");
    for (const attempt of attempts("outsider"))
      await expect(attempt).rejects.toThrow("Room unavailable");
    await expect(
      as("outsider").query(api.members.list, { workspaceId }),
    ).rejects.toThrow("Room unavailable");
    await expect(t.query(api.members.list, { workspaceId })).rejects.toThrow(
      "Sign in required",
    );
    expect(
      await owner.query(api.invitations.list, { workspaceId }),
    ).toHaveLength(1);
  });

  it("applies a new role at once", async () => {
    const { owner, link, join, membershipOf, write } = await family();
    await link("a", "viewer");
    await join("ana", "a");
    await expect(write("ana", "Hello")).rejects.toThrow("Editing permission");
    const membershipId = await membershipOf("ana");
    await owner.mutation(api.members.changeRole, {
      membershipId,
      role: "editor",
    });
    await write("ana", "Hello");
    await owner.mutation(api.members.changeRole, {
      membershipId,
      role: "viewer",
    });
    await expect(write("ana", "Again")).rejects.toThrow("Editing permission");
  });

  it("ends a removed person's access and keeps their words under their name", async () => {
    const { as, t, owner, room, workspaceId, link, join, membershipOf, write } =
      await family();
    await link("a");
    await join("ana", "a", "Ana");
    await write("ana", "The blue lamp");
    await owner.mutation(api.members.remove, {
      membershipId: await membershipOf("Ana"),
    });

    const ana = as("ana");
    await expect(ana.query(api.memories.list, room)).rejects.toThrow(
      "Room unavailable",
    );
    await expect(ana.query(api.members.list, { workspaceId })).rejects.toThrow(
      "Room unavailable",
    );
    await expect(write("ana", "Still here")).rejects.toThrow(
      "Room unavailable",
    );
    expect(await ana.query(api.workspaces.mine, {})).toEqual([]);
    // The link that let them in does not let them back.
    await expect(join("ana", "a")).rejects.toThrow("already used");
    expect(await t.query(api.invitations.preview, { token: "a" })).toEqual({
      status: "used",
    });

    expect(await owner.query(api.memories.list, room)).toMatchObject([
      { text: "The blue lamp", authorName: "Ana" },
    ]);
    await link("again", "viewer");
    await join("ana", "again", "Ana");
    expect(await ana.query(api.memories.list, room)).toHaveLength(1);
  });

  it("keeps an owner in every room, and lets others leave", async () => {
    const { as, owner, link, join, membershipOf, people, workspaceId } =
      await family();
    const membershipId = await membershipOf("Rosa");
    await expect(
      owner.mutation(api.members.remove, { membershipId }),
    ).rejects.toThrow("cannot be changed or removed");
    await expect(
      owner.mutation(api.members.changeRole, { membershipId, role: "viewer" }),
    ).rejects.toThrow("cannot be changed or removed");
    await expect(
      owner.mutation(api.members.leave, { workspaceId }),
    ).rejects.toThrow("cannot leave");
    await link("a", "viewer");
    await join("ana", "a");
    await as("ana").mutation(api.members.leave, { workspaceId });
    expect(await people()).toHaveLength(1);
  });

  it("cannot manage people through a room the caller owns", async () => {
    const { as, link, join, membershipOf } = await family();
    await link("a");
    await join("ana", "a");
    const other = as("other");
    await other.mutation(api.memories.start, {});
    await expect(
      other.mutation(api.members.remove, {
        membershipId: await membershipOf("ana"),
      }),
    ).rejects.toThrow("Room unavailable");
  });
});

describe("names and rooms", () => {
  it("shows everyone who wrote what, and follows a new name", async () => {
    const { as, room, link, join, write } = await family();
    await link("a");
    await join("ana", "a", "Ana");
    await write("owner", "By the window");
    await write("ana", "By the door");
    const names = async (subject: string) =>
      (await as(subject).query(api.memories.list, room)).map((note) => [
        note.text,
        note.authorName,
      ]);
    expect(await names("owner")).toEqual([
      ["By the door", "Ana"],
      ["By the window", "Rosa"],
    ]);
    await as("ana").mutation(api.members.rename, { name: "Aunt Ana" });
    expect(await names("owner")).toContainEqual(["By the door", "Aunt Ana"]);
    expect(await as("ana").query(api.members.myName, {})).toBe("Aunt Ana");
  });

  it("has no name for someone who never chose one", async () => {
    const t = backend();
    const owner = t.withIdentity({ subject: "owner" });
    const { workspaceId } = await owner.mutation(api.memories.start, {});
    expect(await owner.query(api.members.myName, {})).toBeNull();
    expect(await t.query(api.members.myName, {})).toBeNull();
    expect(await owner.query(api.members.list, { workspaceId })).toMatchObject([
      { name: null, role: "owner" },
    ]);
  });

  it("lists a person's rooms with the one that opens by default first", async () => {
    const { t, as, link, join, workspaceId } = await family();
    await link("a", "viewer");
    await join("ana", "a");
    const ana = as("ana");
    const shared: {
      workspaceId: Id<"workspaces">;
      name: string;
      role: string;
    } = { workspaceId, name: "Lounge", role: "viewer" };
    expect(await ana.query(api.workspaces.mine, {})).toEqual([shared]);
    const own = await ana.mutation(api.memories.start, {});
    const rooms = await ana.query(api.workspaces.mine, {});
    expect(rooms).toMatchObject([
      { workspaceId: own.workspaceId, role: "owner" },
      shared,
    ]);
    expect(await ana.query(api.memories.room, {})).toEqual(own);
    expect(await t.query(api.workspaces.mine, {})).toEqual([]);
  });
});
