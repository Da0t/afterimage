import { Webhook } from "standardwebhooks";
import { z } from "zod";

export type PhotonConfiguration = {
  PHOTON_FREE_ACCESS_CONFIRMED?: string;
  PHOTON_SIGNING_SECRET?: string;
  PHOTON_WEBHOOK_ID?: string;
  PHOTON_PROJECT_ID?: string;
  PHOTON_WEBHOOK_PROTOCOL?: string;
};

export function photonConfigured(config: PhotonConfiguration) {
  if (
    config.PHOTON_FREE_ACCESS_CONFIRMED !== "true" ||
    !config.PHOTON_SIGNING_SECRET
  )
    return false;
  if ((config.PHOTON_WEBHOOK_PROTOCOL ?? "v2") === "v2")
    return !!config.PHOTON_PROJECT_ID;
  return (
    config.PHOTON_WEBHOOK_PROTOCOL === "spectrum-v0" && !!config.PHOTON_WEBHOOK_ID
  );
}

const identifier = z.string().min(1).max(300);
const envelope = z.object({
  id: identifier,
  type: z.string().min(1).max(100),
  apiVersion: z.literal("2026-07-01"),
});
const incomingText = envelope.extend({
  type: z.literal("message.received"),
  source: z.literal("imessage.photon"),
  data: z.object({
    projectId: identifier,
    object: z.object({
      id: identifier,
      projectId: identifier,
      platform: z.literal("imessage"),
      status: z.literal("received"),
      space: z.object({ id: identifier, projectId: identifier, kind: z.literal("direct") }),
      sentBy: z.object({
        id: identifier,
        projectId: identifier,
        kind: z.literal("human"),
      }),
      content: z.object({
        type: z.literal("text"),
        text: z.string().min(1).max(20000),
      }),
      timestamps: z.object({ receivedAt: z.string().datetime().max(100) }),
    }),
  }),
});

/** Verify the original bytes before interpreting a single field. Unknown signed events are ignored. */
export function readPhotonV2(
  raw: string,
  headers: Headers,
  secret: string,
  projectId: string,
) {
  const verified: unknown = new Webhook(secret).verify(raw, {
    "webhook-id": headers.get("webhook-id") ?? "",
    "webhook-timestamp": headers.get("webhook-timestamp") ?? "",
    "webhook-signature": headers.get("webhook-signature") ?? "",
  });
  const event = envelope.parse(verified);
  if (event.id !== headers.get("webhook-id")) throw new Error("Event ID mismatch");
  if (event.type !== "message.received") return null;
  const parsed = incomingText.safeParse(verified);
  if (!parsed.success) return null; // New platforms/content types are not private text contributions.
  const { data } = parsed.data;
  const message = data.object;
  if (
    [data.projectId, message.projectId, message.space.projectId, message.sentBy.projectId]
      .some((id) => id !== projectId)
  ) throw new Error("Project mismatch");
  return {
    eventId: event.id,
    sender: `${projectId}:imessage:${message.space.id}:${message.sentBy.id}`,
    text: message.content.text,
    sentAt: message.timestamps.receivedAt,
  };
}
