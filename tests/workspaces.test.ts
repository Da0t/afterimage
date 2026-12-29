import { convexTest } from "convex-test";
import { it, expect } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
const modules = {
  "../convex/workspaces.ts": () => import("../convex/workspaces"),
  "../convex/_generated/server.js": () =>
    import("../convex/_generated/server.js"),
};
it("requires identity, grants owner access and denies outsiders and revoked members", async () => {
  const t = convexTest(schema, modules);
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
  ).rejects.toThrow("Workspace unavailable");
  await t.run(async (ctx) => {
    const m = await ctx.db.query("memberships").first();
    await ctx.db.delete("memberships", m!._id);
  });
  await expect(
    owner.query(api.workspaces.get, { workspaceId }),
  ).rejects.toThrow("Workspace unavailable");
});
