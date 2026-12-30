import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  searchJobs: defineTable({
    workspaceId: v.id("workspaces"),
    memoryId: v.id("memories"),
    status: v.union(
      v.literal("queued"),
      v.literal("running"),
      v.literal("done"),
      v.literal("blocked"),
    ),
    startedAt: v.optional(v.number()),
  }).index("by_workspace_status", ["workspaceId", "status"]),
  searchDocs: defineTable({
    workspaceId: v.id("workspaces"),
    memoryId: v.id("memories"),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_memory", ["memoryId"]),

  memories: defineTable({
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    author: v.string(),
    text: v.string(),
    memoryDate: v.string(),
    evidenceType: v.literal("recollection"),
    revision: v.optional(v.number()),
    history: v.optional(
      v.array(
        v.object({
          text: v.string(),
          memoryDate: v.string(),
          changedAt: v.number(),
          changedBy: v.string(),
        }),
      ),
    ),
    position: v.array(v.number()),
    camera: v.array(v.number()),
    target: v.array(v.number()),
  }).index("by_workspace_version", ["workspaceId", "versionId"]),

  workspaces: defineTable({
    name: v.string(),
    ownerSubject: v.string(),
    searchEnabled: v.optional(v.boolean()),
  }).index("by_owner", ["ownerSubject"]),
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
