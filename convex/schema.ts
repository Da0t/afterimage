import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
// No public functions yet: private records remain inaccessible until membership authorization is implemented.
export default defineSchema({
  workspaces: defineTable({ name: v.string(), ownerSubject: v.string() }),
  memberships: defineTable({
    workspaceId: v.id("workspaces"),
    subject: v.string(),
    role: v.union(v.literal("owner"), v.literal("editor"), v.literal("viewer")),
  }).index("by_workspace_subject", ["workspaceId", "subject"]),
  worlds: defineTable({
    workspaceId: v.id("workspaces"),
    title: v.string(),
  }).index("by_workspace", ["workspaceId"]),
  worldVersions: defineTable({
    workspaceId: v.id("workspaces"),
    worldId: v.id("worlds"),
    eraLabel: v.string(),
    sceneObjectKey: v.optional(v.string()),
  }).index("by_workspace_world", ["workspaceId", "worldId"]),
});
