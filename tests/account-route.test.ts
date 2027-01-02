import { afterEach, expect, it, vi } from "vitest";
import { getFunctionName } from "convex/server";

const calls = vi.hoisted(() => ({ order: [] as string[], more: [true, false], signInFails: false }));
vi.mock("server-only", () => ({}));
vi.mock("@workos-inc/authkit-nextjs", () => ({
  withAuth: async () => ({ user: { id: "user_rosa" }, accessToken: "token" }),
  getWorkOS: () => ({
    userManagement: {
      deleteUser: async (id: string) => {
        if (calls.signInFails) throw new Error("WorkOS down");
        calls.order.push(`sign-in ${id}`);
      },
    },
  }),
}));
vi.mock("convex/nextjs", () => ({
  fetchAction: async (ref: never) => void calls.order.push(getFunctionName(ref)),
  fetchMutation: async (ref: never) => {
    calls.order.push(getFunctionName(ref));
    return { more: calls.more.shift() ?? false };
  },
  fetchQuery: async () => null,
}));
vi.mock("@/server/integrations/monitoring", () => ({ reportFailure: async () => {} }));
vi.mock("@/lib/auth-config", () => ({ isAuthConfigured: () => true }));

afterEach(() => {
  calls.order = [];
  calls.more = [true, false];
  calls.signInFails = false;
});

const remove = async (origin = "http://localhost") => {
  const { DELETE } = await import("@/app/api/account/route");
  return DELETE(new Request("http://localhost/api/account", { method: "DELETE", headers: { origin } }));
};

it("removes the Drive link, then every room, then the sign-in", async () => {
  expect((await remove()).status).toBe(204);
  expect(calls.order).toEqual([
    "cloudProvider:forget",
    "account:forget",
    "account:forget",
    "sign-in user_rosa",
  ]);
});

it("refuses a request from another site", async () => {
  expect((await remove("https://elsewhere.example")).status).toBe(403);
  expect(calls.order).toEqual([]);
});

it("says so when only the sign-in could not be removed", async () => {
  calls.signInFails = true;
  const response = await remove();
  expect(response.status).toBe(503);
  expect((await response.json()).error).toMatch(/rooms are deleted/);
});
