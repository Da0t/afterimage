import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { backend } from "./backend";

const provider = vi.hoisted(() => ({
  list: vi.fn(async () => ({ items: [{ status: "ACTIVE" }], nextCursor: null })),
  link: vi.fn(async () => ({ redirectUrl: "https://accounts.example/approve" })),
}));
vi.mock("@composio/core", () => ({
  Composio: class { connectedAccounts = provider; },
}));
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("COMPOSIO_USER_API_KEY", "test-user-key");
  vi.stubEnv("COMPOSIO_ORG_ID", "test-org");
  vi.stubEnv("COMPOSIO_PROJECT_ID", "test-project");
  vi.stubEnv("COMPOSIO_AUTH_CONFIG_ID", "test-auth-config");
  vi.stubEnv("COMPOSIO_FREE_ACCESS_CONFIRMED", "true");
});
afterEach(() => vi.unstubAllEnvs());

it("keeps developer credentials out of configuration responses and denies outsiders", async () => {
  const t = backend();
  const owner = t.withIdentity({ subject: "owner" });
  const room = await owner.mutation(api.memories.start, {});
  expect(await owner.query(api.cloud.configuration, {})).toEqual({ configured: true, enabled: true });
  await expect(t.query(api.cloud.configuration, {})).rejects.toThrow("Sign in required");
  await expect(t.withIdentity({ subject: "outsider" }).action(api.cloudProvider.list, {
    workspaceId: room.workspaceId,
  })).rejects.toThrow("Room unavailable");
  expect(provider.list).not.toHaveBeenCalled();
});

it("derives provider identity from auth and requires an editor for linking", async () => {
  const t = backend();
  const owner = t.withIdentity({ subject: "owner" });
  const room = await owner.mutation(api.memories.start, {});
  await t.run((ctx) => ctx.db.insert("memberships", {
    workspaceId: room.workspaceId, subject: "viewer", role: "viewer",
  }));
  const viewer = t.withIdentity({ subject: "viewer" });
  expect(await viewer.action(api.cloudProvider.list, { workspaceId: room.workspaceId }))
    .toEqual({ count: 1, hasMore: false });
  expect(provider.list).toHaveBeenCalledWith({
    userIds: ["viewer"], authConfigIds: ["test-auth-config"], statuses: ["ACTIVE"],
  });
  await expect(viewer.action(api.cloudProvider.link, {
    workspaceId: room.workspaceId, callbackUrl: "http://localhost:3000/connections",
  })).rejects.toThrow("Editing permission required");
  expect(provider.link).not.toHaveBeenCalled();
  await owner.action(api.cloudProvider.link, {
    workspaceId: room.workspaceId, callbackUrl: "http://localhost:3000/connections",
  });
  expect(provider.link).toHaveBeenCalledWith("owner", "test-auth-config", {
    callbackUrl: "http://localhost:3000/connections",
  });
});

it("rejects callback injection and honors the no-usage gate", async () => {
  const t = backend();
  const owner = t.withIdentity({ subject: "owner" });
  const room = await owner.mutation(api.memories.start, {});
  for (const callbackUrl of ["https://elsewhere.example/connections", "http://localhost:3000/connections?token=x"]) {
    await expect(owner.action(api.cloudProvider.link, { workspaceId: room.workspaceId, callbackUrl }))
      .rejects.toThrow("callback rejected");
  }
  expect(provider.link).not.toHaveBeenCalled();
  vi.stubEnv("COMPOSIO_FREE_ACCESS_CONFIRMED", "false");
  await expect(owner.action(api.cloudProvider.list, { workspaceId: room.workspaceId }))
    .rejects.toThrow("Cloud connections unavailable");
  expect(provider.list).not.toHaveBeenCalled();
});

it("does not report expired or unfinished consent as a connected Drive account", async () => {
  const t = backend();
  const owner = t.withIdentity({ subject: "owner" });
  const room = await owner.mutation(api.memories.start, {});
  provider.list.mockResolvedValueOnce({
    items: [{ status: "EXPIRED" }, { status: "INITIATED" }, { status: "ACTIVE" }], nextCursor: null,
  });
  expect(await owner.action(api.cloudProvider.list, { workspaceId: room.workspaceId }))
    .toEqual({ count: 1, hasMore: false });
});
