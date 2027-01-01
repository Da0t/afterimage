"use node";
import { action, internalAction, env } from "./_generated/server";
import { internal } from "./_generated/api";
import { v, ConvexError } from "convex/values";
import { AssemblyAI } from "assemblyai";
import { reportFromAction } from "./lib/failures";
import type { Id, Doc } from "./_generated/dataModel";
const allowed = [
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/ogg",
  "audio/webm",
];
function client() {
  if (
    !env.ASSEMBLYAI_API_KEY ||
    env.ASSEMBLYAI_FREE_ACCESS_CONFIRMED !== "true"
  )
    throw new Error("Free account required");
  return new AssemblyAI({ apiKey: env.ASSEMBLYAI_API_KEY });
}
export const upload = action({
  args: {
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    bytes: v.bytes(),
    position: v.array(v.number()),
    camera: v.array(v.number()),
    target: v.array(v.number()),
    mime: v.string(),
    name: v.string(),
  },
  handler: async (ctx, args): Promise<Id<"recordings">> => {
    await ctx.runQuery(internal.voice.authorize, {
      workspaceId: args.workspaceId,
      versionId: args.versionId,
    });
    if (
      !allowed.includes(args.mime) ||
      !args.bytes.byteLength ||
      args.bytes.byteLength > 4 * 1024 * 1024 ||
      args.name.length > 200
    )
      throw new ConvexError("Choose an audio file under 4 MB");
    for (const vector of [args.position, args.camera, args.target])
      if (
        vector.length !== 3 ||
        vector.some((n) => !Number.isFinite(n) || Math.abs(n) > 100)
      )
        throw new ConvexError("Invalid recording viewpoint");
    const bytes = new Uint8Array(args.bytes);
    const signature = String.fromCharCode(...bytes.slice(0, 4));
    const valid =
      signature === "RIFF" ||
      signature === "OggS" ||
      signature.startsWith("ID3") ||
      (bytes[0] === 255 && (bytes[1] & 224) === 224) ||
      (bytes[0] === 26 &&
        bytes[1] === 69 &&
        bytes[2] === 223 &&
        bytes[3] === 163) ||
      String.fromCharCode(...bytes.slice(4, 8)) === "ftyp";
    if (!valid) throw new ConvexError("Audio file signature is not supported");
    const storageId = await ctx.storage.store(
      new Blob([args.bytes], { type: args.mime }),
    );
    try {
      return await ctx.runMutation(internal.voice.create, {
        workspaceId: args.workspaceId,
        versionId: args.versionId,
        storageId,
        mime: args.mime,
        name: args.name,
        position: args.position,
        camera: args.camera,
        target: args.target,
      });
    } catch (error) {
      await ctx.storage.delete(storageId);
      throw error;
    }
  },
});
export const download = action({
  args: { id: v.id("recordings") },
  handler: async (ctx, args): Promise<{ bytes: ArrayBuffer; mime: string }> => {
    const record: Doc<"recordings"> = await ctx.runQuery(
      internal.voice.read,
      args,
    );
    const audio = await ctx.storage.get(record.storageId);
    if (!audio) throw new ConvexError("Recording unavailable");
    await ctx.runQuery(internal.voice.read, args);
    return { bytes: await audio.arrayBuffer(), mime: record.mime };
  },
});
export const submit = internalAction({
  args: { id: v.id("recordings") },
  handler: async (ctx, { id }): Promise<void> => {
    const record: Doc<"recordings"> | null = await ctx.runMutation(
      internal.voice.claim,
      { id },
    );
    if (!record) return;
    if (record.providerId) {
      await ctx.scheduler.runAfter(0, internal.voiceProvider.poll, { id });
      return;
    }
    try {
      const api = client();
      const audio = await ctx.storage.get(record.storageId);
      if (!audio) throw new Error("Original unavailable");
      const url = await api.files.upload(
        new Uint8Array(await audio.arrayBuffer()),
      );
      const result = await api.transcripts.submit({
        audio_url: url,
        speech_models: ["assemblyai-stt-3-7"],
      });
      await ctx.runMutation(internal.voice.update, {
        id,
        status: "processing",
        providerId: result.id,
        polls: 0,
      });
    } catch {
      await ctx.runMutation(internal.voice.update, {
        id,
        status: "blocked",
        error: "Submission outcome needs review. Original audio is preserved.",
      });
      await reportFromAction(env, "transcription.failed", "submit");
    }
  },
});
export const poll = internalAction({
  args: { id: v.id("recordings") },
  handler: async (ctx, { id }): Promise<void> => {
    const record: Doc<"recordings"> | null = await ctx.runQuery(
      internal.voice.job,
      { id },
    );
    if (!record?.providerId || record.status !== "processing") return;
    try {
      const result = await client().transcripts.get(record.providerId);
      if (result.status === "completed") {
        await ctx.runMutation(internal.voice.update, {
          id,
          status: "ready",
          originalTranscript: (result.text ?? "").slice(0, 20000),
        });
        return;
      }
      if (result.status === "error" || (record.polls ?? 0) >= 60)
        throw new Error("Transcription unavailable");
      await ctx.runMutation(internal.voice.update, {
        id,
        status: "processing",
        polls: (record.polls ?? 0) + 1,
      });
    } catch {
      await ctx.runMutation(internal.voice.update, {
        id,
        status: "blocked",
        error: "Transcription paused. Resume using the saved operation ID.",
      });
      await reportFromAction(env, "transcription.failed", "result");
    }
  },
});
/** Pauses before trying again. A transcript cannot be deleted while it is made. */
const FORGET_WAITS_MS = [1, 10, 60, 24 * 60].map((m) => m * 60 * 1000);
/** Deletes AssemblyAI's copy of a recording that was deleted here. */
export const forget = internalAction({
  args: { providerId: v.string(), tries: v.optional(v.number()) },
  handler: async (ctx, { providerId, tries = 0 }): Promise<void> => {
    try {
      await client().transcripts.delete(providerId);
    } catch {
      if (tries < FORGET_WAITS_MS.length)
        await ctx.scheduler.runAfter(
          FORGET_WAITS_MS[tries],
          internal.voiceProvider.forget,
          { providerId, tries: tries + 1 },
        );
      else await reportFromAction(env, "transcription.failed", "delete");
    }
  },
});
