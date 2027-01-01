import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { captureFields } from "./lib/captureFields";

/**
 * The full data model for the planned product. Every private record carries its
 * workspace, so access can always be checked through convex/lib/access.ts.
 *
 * Tables and optional fields marked "Planned" have no code behind them yet.
 * They are here so features can be built side by side. A feature that needs a
 * change should touch only its own tables.
 *
 * People are identified by the verified sign-in subject (`subject`, `author`,
 * `uploadedBy` and so on), never by a value the client sends.
 */
const role = v.union(
  v.literal("owner"),
  v.literal("editor"),
  v.literal("viewer"),
);
/** Scene coordinates, [x, y, z]. */
const vector = v.array(v.number());
const cameraPose = v.object({ camera: vector, target: vector, orbit: v.optional(v.number()) });

export default defineSchema({
  recordings: defineTable({
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    author: v.string(),
    storageId: v.id("_storage"),
    position: v.optional(v.array(v.number())),
    camera: v.optional(v.array(v.number())),
    target: v.optional(v.array(v.number())),
    mime: v.string(),
    name: v.string(),
    status: v.union(
      v.literal("stored"),
      v.literal("queued"),
      v.literal("submitting"),
      v.literal("processing"),
      v.literal("ready"),
      v.literal("blocked"),
    ),
    providerId: v.optional(v.string()),
    polls: v.optional(v.number()),
    originalTranscript: v.optional(v.string()),
    editedTranscript: v.optional(v.string()),
    error: v.optional(v.string()),
  }).index("by_workspace_version", ["workspaceId", "versionId"]),

  photonCodes: defineTable({
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    codeHash: v.string(),
    expiresAt: v.number(),
    owner: v.string(),
    used: v.boolean(),
  })
    .index("by_hash", ["codeHash"])
    .index("by_workspace", ["workspaceId"])
    .index("by_version", ["versionId"]),
  photonPairs: defineTable({
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    senderHash: v.string(),
    active: v.boolean(),
  })
    .index("by_sender", ["senderHash"])
    .index("by_workspace", ["workspaceId"])
    .index("by_version", ["versionId"]),
  photonEvents: defineTable({ eventHash: v.string() }).index("by_hash", [
    "eventHash",
  ]),

  // Rooms and people

  workspaces: defineTable({
    name: v.string(),
    ownerSubject: v.string(),
    searchEnabled: v.optional(v.boolean()),
  }).index("by_owner", ["ownerSubject"]),

  memberships: defineTable({
    workspaceId: v.id("workspaces"),
    subject: v.string(),
    role,
  })
    .index("by_workspace_subject", ["workspaceId", "subject"])
    .index("by_subject_role", ["subject", "role"]),

  // The name each person chose. Everyone they share a room with can see it.
  users: defineTable({
    subject: v.string(),
    name: v.string(),
  }).index("by_subject", ["subject"]),

  // Single-use links. Holds a hash of the token, never the token.
  invitations: defineTable({
    workspaceId: v.id("workspaces"),
    tokenHash: v.string(),
    role: v.union(v.literal("editor"), v.literal("viewer")),
    invitedBy: v.string(),
    expiresAt: v.number(),
    acceptedBy: v.optional(v.string()),
    acceptedAt: v.optional(v.number()),
    revokedAt: v.optional(v.number()),
    expiredAt: v.optional(v.number()),
  })
    .index("by_token_hash", ["tokenHash"])
    // Links that still work have none of the three times set.
    .index("by_workspace_state", [
      "workspaceId",
      "acceptedAt",
      "revokedAt",
      "expiredAt",
    ]),

  // Places and their dated scenes

  // A read-only link to one version of a room. Only a hash of the link is
  // kept, so a copy of the database cannot open anything. See convex/shares.ts.
  shareLinks: defineTable({
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    tokenHash: v.string(),
    createdBy: v.string(),
    revoked: v.optional(v.boolean()),
  })
    .index("by_token", ["tokenHash"])
    .index("by_workspace", ["workspaceId"])
    .index("by_version", ["versionId"]),

  worlds: defineTable({
    workspaceId: v.id("workspaces"),
    title: v.string(),
    // The version a room opens on. Without it, the oldest one opens.
    activeVersionId: v.optional(v.id("worldVersions")),
  }).index("by_workspace", ["workspaceId"]),

  worldVersions: defineTable({
    workspaceId: v.id("workspaces"),
    worldId: v.id("worlds"),
    eraLabel: v.string(),
    sceneObjectKey: v.optional(v.string()),
    // The stored scene. Without one, the version shows the built-in lounge.
    sceneAssetId: v.optional(v.id("assets")),
    // Free text, because the date can be approximate or unknown.
    approximateDate: v.optional(v.string()),
    // Planned: position on the timeline when the date alone cannot decide it.
    sortOrder: v.optional(v.number()),
    startView: v.optional(cameraPose),
    // Sixteen numbers, column by column, applied to the scene when it opens.
    transform: v.optional(v.array(v.number())),
    // How the geometry was made, in words shown to people.
    provenance: v.optional(v.string()),
    parentVersionId: v.optional(v.id("worldVersions")),
    createdBy: v.optional(v.string()),
  }).index("by_workspace_world", ["workspaceId", "worldId"]),

  // Private photos and scene files. Planned: recordings.
  assets: defineTable({
    workspaceId: v.id("workspaces"),
    storageId: v.id("_storage"),
    kind: v.union(v.literal("photo"), v.literal("audio"), v.literal("scene")),
    contentType: v.string(),
    sizeBytes: v.number(),
    sha256: v.string(),
    uploadedBy: v.string(),
    name: v.optional(v.string()),
    // When the source was captured. The upload date is _creationTime.
    captureDate: v.optional(v.string()),
    // Originals are never replaced. Anything made from them says so.
    provenance: v.union(v.literal("original"), v.literal("derived")),
    parentAssetIds: v.optional(v.array(v.id("assets"))),
    // "processing" until something in the room uses it. See convex/assets.ts.
    state: v.union(
      v.literal("processing"),
      v.literal("ready"),
      v.literal("failed"),
    ),
  })
    .index("by_workspace_kind", ["workspaceId", "kind"])
    .index("by_workspace_sha256", ["workspaceId", "sha256"]),

  // Memories and their evidence

  memories: defineTable({
    sourceContributionId: v.optional(v.id("contributions")),
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    author: v.string(),
    text: v.string(),
    // The date the memory describes. The date it was written is _creationTime.
    memoryDate: v.string(),
    // What the words are. They stay a recollection when a photo backs them up:
    // originals stand beside the words, in the evidence table. Planned:
    // "original" for words taken from a source, "inference" for words made by AI.
    evidenceType: v.union(
      v.literal("recollection"),
      v.literal("original"),
      v.literal("inference"),
    ),
    revision: v.optional(v.number()),
    history: v.optional(
      v.array(
        v.object({
          text: v.string(),
          memoryDate: v.string(),
          changedAt: v.number(),
          // Who wrote the wording that replaced this one.
          changedBy: v.string(),
          // Who accepted it, when it was suggested by someone else.
          acceptedBy: v.optional(v.string()),
        }),
      ),
    ),
    position: vector,
    camera: vector,
    target: vector,
    transcript: v.optional(v.string()),
    // Another person's account of the same moment. Always points at the first
    // account, never at one that points further.
    accountOfMemoryId: v.optional(v.id("memories")),
  })
    .index("by_workspace_version", ["workspaceId", "versionId"])
    .index("by_first_account", ["accountOfMemoryId"]),

  // The original files behind a memory, or behind a suggested correction. Each
  // row has one of the two. See convex/lib/evidence.ts.
  evidence: defineTable({
    workspaceId: v.id("workspaces"),
    assetId: v.id("assets"),
    memoryId: v.optional(v.id("memories")),
    correctionId: v.optional(v.id("corrections")),
    addedBy: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_asset", ["assetId"])
    .index("by_memory", ["memoryId"])
    .index("by_correction", ["correctionId"]),

  // Planned: where a memory sits in a version other than the one it was saved
  // in. Separate scenes have separate origins, so positions do not carry over.
  hotspots: defineTable({
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    memoryId: v.id("memories"),
    position: vector,
    view: cameraPose,
    label: v.optional(v.string()),
  })
    .index("by_workspace_version", ["workspaceId", "versionId"])
    .index("by_memory", ["memoryId"]),

  // Changes suggested by someone other than the author.
  corrections: defineTable({
    workspaceId: v.id("workspaces"),
    memoryId: v.id("memories"),
    // The memory's revision when this was proposed, to detect later edits.
    baseRevision: v.number(),
    text: v.string(),
    memoryDate: v.string(),
    proposedBy: v.string(),
    decision: v.union(
      v.literal("pending"),
      v.literal("accepted"),
      v.literal("declined"),
    ),
    reviewedBy: v.optional(v.string()),
    reviewedAt: v.optional(v.number()),
  })
    .index("by_workspace_decision", ["workspaceId", "decision"])
    .index("by_memory", ["memoryId"]),

  // Who did what. Never holds private content, so deleting a memory deletes its
  // words everywhere. Write to it with record in convex/lib/activity.ts.
  activity: defineTable({
    workspaceId: v.id("workspaces"),
    actor: v.string(),
    action: v.string(),
    // The other person involved, such as whose correction was accepted.
    about: v.optional(v.string()),
    memoryId: v.optional(v.id("memories")),
    versionId: v.optional(v.id("worldVersions")),
  }).index("by_workspace", ["workspaceId"]),

  // Background work

  // Durable state for photo checks, see convex/captureReviews.ts. Planned:
  // transcription and reconstruction.
  generationJobs: defineTable({
    workspaceId: v.id("workspaces"),
    kind: v.union(
      v.literal("transcription"),
      v.literal("capture-review"),
      v.literal("reconstruction"),
    ),
    status: v.union(
      v.literal("queued"),
      v.literal("awaiting-approval"),
      v.literal("running"),
      v.literal("ready"),
      v.literal("failed"),
      v.literal("cancelled"),
    ),
    stage: v.optional(v.string()),
    // Identifies the exact inputs, so a repeated request finds the same job.
    inputFingerprint: v.string(),
    inputAssetIds: v.array(v.id("assets")),
    attempts: v.number(),
    requestedBy: v.string(),
    approvedBy: v.optional(v.string()),
    approvedAt: v.optional(v.number()),
    providerOperationId: v.optional(v.string()),
    // A short code. Provider messages can contain private content.
    errorCode: v.optional(v.string()),
    memoryId: v.optional(v.id("memories")),
    versionId: v.optional(v.id("worldVersions")),
    outputAssetId: v.optional(v.id("assets")),
    // What a photo check looked at. Measurements only, never the photos.
    capture: v.optional(captureFields),
  })
    .index("by_workspace_kind", ["workspaceId", "kind"])
    .index("by_workspace_status", ["workspaceId", "status"])
    .index("by_workspace_fingerprint", ["workspaceId", "inputFingerprint"])
    .index("by_memory", ["memoryId"]),

  // Planned: messages from paired senders, held for approval.
  contributions: defineTable({
    versionId: v.optional(v.id("worldVersions")),
    senderHash: v.optional(v.string()),
    originalText: v.optional(v.string()),
    sentAt: v.optional(v.string()),
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("approved"),
        v.literal("rejected"),
      ),
    ),
    reviewer: v.optional(v.string()),
    workspaceId: v.id("workspaces"),
    senderSubject: v.string(),
    // The provider's event ID, so a repeated delivery is accepted once.
    externalEventId: v.string(),
    text: v.optional(v.string()),
    assetIds: v.array(v.id("assets")),
    reviewState: v.union(
      v.literal("pending"),
      v.literal("accepted"),
      v.literal("declined"),
    ),
    reviewedBy: v.optional(v.string()),
  })
    .index("by_external_event", ["externalEventId"])
    .index("by_workspace_state", ["workspaceId", "reviewState"])
    .index("by_workspace_version", ["workspaceId", "versionId"]),

  // Search index bookkeeping

  searchJobs: defineTable({
    workspaceId: v.id("workspaces"),
    memoryId: v.id("memories"),
    status: v.union(
      v.literal("queued"),
      v.literal("running"),
      // The provider is still reading the note. The job runs again shortly.
      v.literal("waiting"),
      v.literal("done"),
      v.literal("blocked"),
    ),
    startedAt: v.optional(v.number()),
    // Counts claims, so a late report from an abandoned run can be ignored.
    attempts: v.optional(v.number()),
    // How often this job has waited for the provider.
    waits: v.optional(v.number()),
  })
    .index("by_workspace_status", ["workspaceId", "status"])
    .index("by_memory_status", ["memoryId", "status"]),

  // One row per memory that the search provider may hold a copy of.
  searchDocs: defineTable({
    workspaceId: v.id("workspaces"),
    memoryId: v.id("memories"),
    // The revision the provider accepted. Unset until it has, or if it failed.
    sentRevision: v.optional(v.number()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_memory", ["memoryId"]),
});
