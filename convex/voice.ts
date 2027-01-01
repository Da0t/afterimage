import { requireEditor, requireMember } from "./lib/access";
import {
  query,
  mutation,
  internalQuery,
  internalMutation,
  env,
} from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
async function access(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  write = false,
) {
  return write
    ? await requireEditor(ctx, workspaceId)
    : await requireMember(ctx, workspaceId);
}
export const authorize = internalQuery({
  args: { workspaceId: v.id("workspaces"), versionId: v.id("worldVersions") },
  handler: async (ctx, args) => {
    const { user } = await access(ctx, args.workspaceId, true);
    const version = await ctx.db.get("worldVersions", args.versionId);
    if (version?.workspaceId !== args.workspaceId)
      throw new ConvexError("Room unavailable");
    return user.subject;
  },
});
export const create = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    storageId: v.id("_storage"),
    position: v.array(v.number()),
    camera: v.array(v.number()),
    target: v.array(v.number()),
    mime: v.string(),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await access(ctx, args.workspaceId, true);
    const version = await ctx.db.get("worldVersions", args.versionId);
    if (version?.workspaceId !== args.workspaceId)
      throw new ConvexError("Room unavailable");
    return await ctx.db.insert("recordings", {
      ...args,
      author: user.subject,
      status: "stored",
    });
  },
});
export const list = query({
  args: { workspaceId: v.id("workspaces"), versionId: v.id("worldVersions") },
  handler: async (ctx, args) => {
    await access(ctx, args.workspaceId);
    const version = await ctx.db.get("worldVersions", args.versionId);
    if (version?.workspaceId !== args.workspaceId)
      throw new ConvexError("Room unavailable");
    const docs = await ctx.db
      .query("recordings")
      .withIndex("by_workspace_version", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("versionId", args.versionId),
      )
      .order("desc")
      .take(30);
    return {
      configured:
        !!env.ASSEMBLYAI_API_KEY &&
        env.ASSEMBLYAI_FREE_ACCESS_CONFIRMED === "true",
      items: docs.map((record) => ({
        _id: record._id,
        _creationTime: record._creationTime,
        name: record.name,
        mime: record.mime,
        author: record.author,
        status: record.status,
        error: record.error,
        originalTranscript: record.originalTranscript,
        editedTranscript: record.editedTranscript,
        position: record.position,
        camera: record.camera,
        target: record.target,
      })),
    };
  },
});
export const read = internalQuery({
  args: { id: v.id("recordings") },
  handler: async (ctx, { id }) => {
    const record = await ctx.db.get("recordings", id);
    if (!record) throw new ConvexError("Recording unavailable");
    await access(ctx, record.workspaceId);
    return record;
  },
});
export const job = internalQuery({
  args: { id: v.id("recordings") },
  handler: async (ctx, { id }) => await ctx.db.get("recordings", id),
});
export const claim = internalMutation({
  args: { id: v.id("recordings") },
  handler: async (ctx, { id }) => {
    const record = await ctx.db.get("recordings", id);
    if (record?.status !== "queued") return null;
    await ctx.db.patch("recordings", id, {
      status: record.providerId ? "processing" : "submitting",
    });
    return record;
  },
});
export const update = internalMutation({
  args: {
    id: v.id("recordings"),
    status: v.union(
      v.literal("processing"),
      v.literal("ready"),
      v.literal("blocked"),
    ),
    providerId: v.optional(v.string()),
    originalTranscript: v.optional(v.string()),
    error: v.optional(v.string()),
    polls: v.optional(v.number()),
  },
  handler: async (ctx, { id, ...changes }) => {
    const record = await ctx.db.get("recordings", id);
    if (!record) {
      // It was deleted while it was being sent.
      if (changes.providerId)
        await ctx.scheduler.runAfter(0, internal.voiceProvider.forget, {
          providerId: changes.providerId,
        });
      return;
    }
    await ctx.db.patch("recordings", id, changes);
    if (changes.status === "processing")
      await ctx.scheduler.runAfter(10000, internal.voiceProvider.poll, { id });
  },
});
export const transcribe = mutation({
  args: { id: v.id("recordings"), consent: v.boolean() },
  handler: async (ctx, { id, consent }) => {
    const record = await ctx.db.get("recordings", id);
    if (!record || !consent)
      throw new ConvexError("Audio sharing approval required");
    const { user, membership } = await access(ctx, record.workspaceId, true);
    if (record.author !== user.subject && membership.role !== "owner")
      throw new ConvexError("Editing permission required");
    if (
      !env.ASSEMBLYAI_API_KEY ||
      env.ASSEMBLYAI_FREE_ACCESS_CONFIRMED !== "true"
    )
      throw new ConvexError("Free transcription account is not configured");
    if (!["stored", "blocked"].includes(record.status))
      throw new ConvexError("Recording is already processing");
    if (record.status === "blocked" && !record.providerId)
      throw new ConvexError(
        "Check the provider account before resubmitting an unknown result",
      );
    await ctx.db.patch("recordings", id, {
      status: "queued",
      error: undefined,
    });
    await ctx.scheduler.runAfter(0, internal.voiceProvider.submit, { id });
  },
});
export const editTranscript = mutation({
  args: { id: v.id("recordings"), text: v.string() },
  handler: async (ctx, { id, text }) => {
    const record = await ctx.db.get("recordings", id);
    if (!record) throw new ConvexError("Recording unavailable");
    const { user, membership } = await access(ctx, record.workspaceId, true);
    if (record.author !== user.subject && membership.role !== "owner")
      throw new ConvexError("Editing permission required");
    if (text.length > 20000) throw new ConvexError("Transcript is too long");
    await ctx.db.patch("recordings", id, { editedTranscript: text });
  },
});
