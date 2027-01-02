import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { backend, viewpoint } from "./backend";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const note = (text: string) => ({
  text,
  memoryDate: "1998",
  ...viewpoint,
});

/** Rosa's room, shared with Ana, and Ana's own room that Rosa was invited to. */
async function twoFamilies() {
  const t = backend();
  const as = (subject: string) => t.withIdentity({ subject });
  const rosas = await as("rosa").mutation(api.memories.start, {});
  const anas = await as("ana").mutation(api.memories.start, {});
  await t.run(async (ctx) => {
    await ctx.db.insert("memberships", { workspaceId: rosas.workspaceId, subject: "ana", role: "editor" });
    await ctx.db.insert("memberships", { workspaceId: anas.workspaceId, subject: "rosa", role: "editor" });
  });
  await as("rosa").mutation(api.members.rename, { name: "Rosa" });
  await as("rosa").mutation(api.memories.save, { ...rosas, ...note("Rosa's kitchen") });
  await as("ana").mutation(api.memories.save, { ...rosas, ...note("Ana in Rosa's kitchen") });
  await as("rosa").mutation(api.memories.save, { ...anas, ...note("Rosa at Ana's") });
  const settle = () => t.finishAllScheduledFunctions(vi.runAllTimers);
  return { t, as, rosas, anas, settle };
}

it("says what goes with the account before it is deleted", async () => {
  const { as } = await twoFamilies();
  expect(await as("rosa").query(api.account.contents, {})).toEqual({
    owned: 1,
    sharedWith: 1,
    joined: 1,
  });
  await expect(backend().query(api.account.contents, {})).rejects.toThrow("Sign in required");
});

it("deletes the rooms a person owns and leaves the others, keeping what they wrote there", async () => {
  const { t, as, rosas, anas, settle } = await twoFamilies();
  expect(await as("rosa").mutation(api.account.forget, {})).toEqual({ more: false });
  await settle();

  // Rosa's room is gone for Ana too, with everything in it.
  await expect(as("ana").query(api.memories.list, rosas)).rejects.toThrow();
  const left = await t.run(async (ctx) => ({
    memberships: await ctx.db.query("memberships").collect(),
    memories: await ctx.db.query("memories").collect(),
    users: await ctx.db.query("users").collect(),
    workspaces: await ctx.db.query("workspaces").collect(),
  }));
  expect(left.workspaces.map(({ _id }) => _id)).toEqual([anas.workspaceId]);
  expect(left.memberships.map(({ subject }) => subject)).toEqual(["ana"]);
  expect(left.users.filter(({ subject }) => subject === "rosa")).toEqual([]);
  // What Rosa wrote in Ana's room stays there.
  expect(left.memories.map(({ text }) => text)).toEqual(["Rosa at Ana's"]);
  expect((await as("ana").query(api.memories.list, anas)).map(({ text }) => text)).toEqual(["Rosa at Ana's"]);

  // Running it again is harmless, so a stopped try can be repeated.
  expect(await as("rosa").mutation(api.account.forget, {})).toEqual({ more: false });
  expect(await as("rosa").query(api.account.contents, {})).toEqual({ owned: 0, sharedWith: 0, joined: 0 });
});

it("goes ten rooms at a time and says when more are left", async () => {
  const { t, as, settle } = await twoFamilies();
  for (let i = 0; i < 11; i++) await as("rosa").mutation(api.workspaces.create, { name: `Room ${i}` });
  expect(await as("rosa").mutation(api.account.forget, {})).toEqual({ more: true });
  expect(await as("rosa").mutation(api.account.forget, {})).toEqual({ more: false });
  await settle();
  const rosa = await t.run(async (ctx) => ({
    memberships: (await ctx.db.query("memberships").collect()).filter(({ subject }) => subject === "rosa"),
    owned: (await ctx.db.query("workspaces").collect()).filter(({ ownerSubject }) => ownerSubject === "rosa"),
  }));
  expect(rosa).toEqual({ memberships: [], owned: [] });
});

it("refuses someone who is not signed in", async () => {
  await expect(backend().mutation(api.account.forget, {})).rejects.toThrow("Sign in required");
});
