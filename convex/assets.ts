import {
  httpAction,
  internalMutation,
  internalQuery,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v, ConvexError } from "convex/values";
import { requireEditor, requireMember } from "./lib/access";
import {
  FILE_LIMITS,
  ROOM_LIMIT,
  contentTypeOf,
  isStoredKind,
  sha256,
  type StoredKind,
} from "./lib/files";

/**
 * Private files. They travel only through the HTTP actions below, which check
 * the membership on every request. Never return a storage ID or a storage URL
 * to a client: anyone holding such a URL can open the file until it is deleted.
 *
 * An upload starts as "processing". The mutation that puts it to use calls
 * keepAsset, and anything still unused after a day is deleted.
 */
const UNUSED_FOR_MS = 24 * 60 * 60 * 1000;
/** Bounds the reads below. The size limit is normally reached first. */
const MAX_FILES = 500;

const upload = {
  workspaceId: v.id("workspaces"),
  kind: v.union(v.literal("photo"), v.literal("scene")),
  sizeBytes: v.number(),
  sha256: v.string(),
};
type Upload = {
  workspaceId: Id<"workspaces">;
  kind: StoredKind;
  sizeBytes: number;
  sha256: string;
};

/** Checks that this person may add this file. Returns the room's own copy if it has one. */
async function admit(ctx: QueryCtx, args: Upload) {
  const { user } = await requireEditor(ctx, args.workspaceId);
  const same = await ctx.db
    .query("assets")
    .withIndex("by_workspace_sha256", (q) =>
      q.eq("workspaceId", args.workspaceId).eq("sha256", args.sha256),
    )
    .take(10);
  const existing = same.find((asset) => asset.kind === args.kind);
  if (existing) return { user, existing: existing._id };
  if (!args.sizeBytes) throw new ConvexError("This file is empty.");
  const { bytes, label } = FILE_LIMITS[args.kind];
  if (args.sizeBytes > bytes)
    throw new ConvexError(`Choose a ${args.kind} smaller than ${label}.`);
  const files = await ctx.db
    .query("assets")
    .withIndex("by_workspace_kind", (q) =>
      q.eq("workspaceId", args.workspaceId),
    )
    .take(MAX_FILES);
  const used = files.reduce((sum, file) => sum + file.sizeBytes, 0);
  if (files.length >= MAX_FILES || used + args.sizeBytes > ROOM_LIMIT.bytes)
    throw new ConvexError(
      `This room is full. It can hold ${ROOM_LIMIT.label} of files.`,
    );
  return { user, existing: null };
}

export const check = internalQuery({
  args: upload,
  handler: async (ctx, args) => (await admit(ctx, args)).existing,
});

/** Records a stored file. Two people can send the same one at once, so it checks again. */
export const record = internalMutation({
  args: {
    ...upload,
    storageId: v.id("_storage"),
    contentType: v.string(),
    name: v.optional(v.string()),
    captureDate: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<Id<"assets">> => {
    const { user, existing } = await admit(ctx, args);
    if (existing) {
      await ctx.storage.delete(args.storageId);
      return existing;
    }
    const assetId = await ctx.db.insert("assets", {
      ...args,
      uploadedBy: user.subject,
      provenance: args.kind === "scene" ? "derived" : "original",
      state: "processing",
    });
    await ctx.scheduler.runAfter(UNUSED_FOR_MS, internal.assets.dropUnused, {
      assetId,
    });
    return assetId;
  },
});

export const dropUnused = internalMutation({
  args: { assetId: v.id("assets") },
  handler: async (ctx, { assetId }) => {
    const asset = await ctx.db.get("assets", assetId);
    if (asset?.state === "processing") await deleteAsset(ctx, assetId);
  },
});

/** Finds the stored file behind an asset, for members of its room only. */
export const locate = internalQuery({
  args: { assetId: v.string() },
  handler: async (ctx, args) => {
    const assetId = ctx.db.normalizeId("assets", args.assetId);
    const asset = assetId && (await ctx.db.get("assets", assetId));
    // The same answer whether it never existed or belongs to someone else.
    if (!asset) throw new ConvexError("Room unavailable");
    await requireMember(ctx, asset.workspaceId);
    const { storageId, contentType } = asset;
    return { storageId, contentType, sha256: asset.sha256 };
  },
});

/** Call from the mutation that puts an upload to use, after its access check. */
export async function keepAsset(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  assetId: Id<"assets">,
  kind: StoredKind,
) {
  const asset = await ctx.db.get("assets", assetId);
  if (asset?.workspaceId !== workspaceId || asset.kind !== kind)
    throw new ConvexError("This file is no longer here. Add it again.");
  if (asset.state !== "ready")
    await ctx.db.patch("assets", assetId, { state: "ready" });
  return asset;
}

export async function deleteAsset(ctx: MutationCtx, assetId: Id<"assets">) {
  const asset = await ctx.db.get("assets", assetId);
  if (!asset) return;
  await ctx.storage.delete(asset.storageId);
  await ctx.db.delete("assets", assetId);
}

/**
 * Any site may call these, because a request proves nothing without its token.
 * There are no cookies here for another site to borrow.
 */
const open = { "Access-Control-Allow-Origin": "*" };

export const preflight = httpAction(
  async () =>
    new Response(null, {
      status: 204,
      headers: {
        ...open,
        "Access-Control-Allow-Methods": "GET, POST",
        "Access-Control-Allow-Headers":
          "Authorization, Content-Type, If-None-Match",
        "Access-Control-Max-Age": "86400",
      },
    }),
);

const refuse = (status: number, error: string) =>
  Response.json({ error }, { status, headers: open });

/** Expected refusals keep their message. Anything else says nothing about its cause. */
function explain(error: unknown) {
  if (!(error instanceof ConvexError) || typeof error.data !== "string")
    return refuse(500, "Something went wrong. Try again.");
  const status =
    {
      "Sign in required": 401,
      "Editing permission required": 403,
      "Room unavailable": 404,
    }[error.data] ?? 400;
  return refuse(status, error.data);
}

/** POST /assets?workspaceId&kind&sizeBytes&sha256, with the file as the body. */
export const receive = httpAction(async (ctx, request) => {
  const params = new URL(request.url).searchParams;
  const kind = params.get("kind");
  const sizeBytes = Number(params.get("sizeBytes"));
  const hash = params.get("sha256") ?? "";
  if (
    !isStoredKind(kind) ||
    !Number.isSafeInteger(sizeBytes) ||
    sizeBytes < 0 ||
    !/^[0-9a-f]{64}$/.test(hash)
  )
    return refuse(400, "This upload is incomplete.");
  const details = {
    workspaceId: params.get("workspaceId") as Id<"workspaces">,
    kind,
    sizeBytes,
    sha256: hash,
  };
  try {
    // Refused uploads and files the room already has end here, unread.
    const existing = await ctx.runQuery(internal.assets.check, details);
    if (existing)
      return Response.json({ assetId: existing }, { headers: open });

    const bytes = await request.arrayBuffer();
    if (bytes.byteLength !== sizeBytes || (await sha256(bytes)) !== hash)
      return refuse(400, "The file was damaged on the way. Try again.");
    const contentType = contentTypeOf(kind, new Uint8Array(bytes));
    if (!contentType)
      return refuse(
        415,
        kind === "photo"
          ? "Choose a JPG or PNG photo."
          : "Choose an SPZ or room JSON scene file.",
      );
    const storageId = await ctx.storage.store(
      new Blob([bytes], { type: contentType }),
    );
    try {
      const assetId = await ctx.runMutation(internal.assets.record, {
        ...details,
        storageId,
        contentType,
        name: params.get("name")?.slice(0, 200) || undefined,
        captureDate: params.get("captureDate")?.slice(0, 100) || undefined,
      });
      return Response.json({ assetId }, { headers: open });
    } catch (error) {
      await ctx.storage.delete(storageId);
      throw error;
    }
  } catch (error) {
    return explain(error);
  }
});

/**
 * POST /shared with the link as plain text: the scene behind a read-only link,
 * with no sign-in. The link stays out of the address, so no log records it.
 */
export const sendShared = httpAction(async (ctx, request) => {
  try {
    const file = await ctx.runQuery(internal.shares.sceneFile, {
      token: (await request.text()).slice(0, 100).trim(),
    });
    const headers = {
      ...open,
      ETag: `"${file.sha256}"`,
      "Cache-Control": "private, no-store",
      "Content-Type": file.contentType,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    };
    if (request.headers.get("If-None-Match") === headers.ETag)
      return new Response(null, { status: 304, headers });
    const blob = await ctx.storage.get(file.storageId);
    if (!blob) return refuse(404, "Link unavailable");
    return new Response(blob, { headers });
  } catch (error) {
    if (error instanceof ConvexError && error.data === "Link unavailable")
      return refuse(404, "Link unavailable");
    return explain(error);
  }
});

/**
 * GET /assets/<id>. A browser that kept a copy sends its hash and gets a short
 * 304 back, so the membership is checked each time but the file is sent once.
 */
export const send = httpAction(async (ctx, request) => {
  try {
    const file = await ctx.runQuery(internal.assets.locate, {
      assetId: new URL(request.url).pathname.split("/").pop() ?? "",
    });
    const headers = {
      ...open,
      ETag: `"${file.sha256}"`,
      // The app keeps its own copy, which it can delete on sign-out.
      "Cache-Control": "private, no-store",
      "Content-Type": file.contentType,
      "X-Content-Type-Options": "nosniff",
    };
    if (request.headers.get("If-None-Match") === headers.ETag)
      return new Response(null, { status: 304, headers });
    const blob = await ctx.storage.get(file.storageId);
    if (!blob) return refuse(404, "Room unavailable");
    return new Response(blob, { headers });
  } catch (error) {
    return explain(error);
  }
});
