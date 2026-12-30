import { it, expect } from "vitest";
import { api } from "../convex/_generated/api";
import { backend } from "./backend";

it("requires identity, grants owner access and denies outsiders and revoked members", async () => {
  const t = backend();
  await expect(
    t.mutation(api.workspaces.create, { name: "Home" }),
  ).rejects.toThrow("Sign in required");
  const owner = t.withIdentity({ subject: "owner" });
  const workspaceId = await owner.mutation(api.workspaces.create, {
    name: "Home",
  });
  expect((await owner.query(api.workspaces.get, { workspaceId }))?.name).toBe(
    "Home",
  );
  await expect(
    t
      .withIdentity({ subject: "other" })
      .query(api.workspaces.get, { workspaceId }),
  ).rejects.toThrow("Room unavailable");
  await t.run(async (ctx) => {
    const m = await ctx.db.query("memberships").first();
    await ctx.db.delete("memberships", m!._id);
  });
  await expect(
    owner.query(api.workspaces.get, { workspaceId }),
  ).rejects.toThrow("Room unavailable");
});
