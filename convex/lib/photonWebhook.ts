import { z } from "zod";

/** The shape of Photon's events that this code was written for. */
export const PHOTON_API_VERSION = "2026-07-01";

/** Older or newer deliveries are refused, so a copied one cannot be replayed. */
const OLDEST_SECONDS = 300;

function fromBase64(text: string) {
  try {
    return Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
  } catch {
    return null;
  }
}

/**
 * Checks that Photon sent this exact body. Photon signs in the Standard
 * Webhooks format: https://photon.codes/docs/beta/message-delivery/webhook
 *
 * Returns the event's ID, which stays the same when Photon delivers it again.
 */
export async function verifiedEventId(
  headers: Headers,
  body: Uint8Array<ArrayBuffer>,
  secret: string,
  now = Date.now(),
) {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!id || id.length > 300 || !signatures) return null;
  if (!timestamp || !/^\d{1,12}$/.test(timestamp)) return null;
  if (Math.abs(now / 1000 - Number(timestamp)) > OLDEST_SECONDS) return null;
  const keyBytes = fromBase64(secret.trim().replace(/^whsec_/, ""));
  if (!keyBytes?.length) return null;

  const start = new TextEncoder().encode(`${id}.${timestamp}.`);
  const signed = new Uint8Array(start.length + body.length);
  signed.set(start);
  signed.set(body, start.length);
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  // While a secret is being replaced, Photon signs with the old and the new one.
  for (const entry of signatures.split(" ").slice(0, 10)) {
    const signature = entry.startsWith("v1,") && fromBase64(entry.slice(3));
    if (
      signature &&
      (await crypto.subtle.verify("HMAC", key, signature, signed))
    )
      return id;
  }
  return null;
}

/** Only what is used here. Photon sends more, and may add to it. */
const receivedText = z.object({
  type: z.literal("message.received"),
  apiVersion: z.literal(PHOTON_API_VERSION),
  data: z.object({
    projectId: z.string(),
    object: z.object({
      platform: z.literal("imessage"),
      status: z.literal("received"),
      // A pairing covers one person, not everyone in a group.
      space: z.object({ kind: z.literal("direct") }),
      sentBy: z.object({
        id: z.string().min(1).max(300),
        kind: z.literal("human"),
      }),
      content: z.object({
        type: z.literal("text"),
        text: z.string().min(1).max(20000),
      }),
      timestamps: z.object({ receivedAt: z.string().max(100) }),
    }),
  }),
});

/** A text someone sent to this project, or null for any other event. */
export function textFrom(event: unknown, projectId: string) {
  const parsed = receivedText.safeParse(event);
  if (!parsed.success || parsed.data.data.projectId !== projectId) return null;
  const { platform, sentBy, content, timestamps } = parsed.data.data.object;
  return {
    sender: `${platform}:${sentBy.id}`,
    text: content.text,
    sentAt: timestamps.receivedAt,
  };
}
