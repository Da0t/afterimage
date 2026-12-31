import { httpRouter } from "convex/server";
import { preflight, receive, send } from "./assets";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { digest, photonSettings } from "./photon";
import { textFrom, verifiedEventId } from "./lib/photonWebhook";
const router = httpRouter();
router.route({ path: "/assets", method: "POST", handler: receive });
router.route({ path: "/assets", method: "OPTIONS", handler: preflight });
router.route({ pathPrefix: "/assets/", method: "GET", handler: send });
router.route({ pathPrefix: "/assets/", method: "OPTIONS", handler: preflight });
router.route({
  path: "/photon",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const settings = photonSettings();
    if (!settings) return new Response("Not configured", { status: 503 });
    const reader = request.body?.getReader();
    if (!reader) return new Response("Body required", { status: 400 });
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 1024 * 1024) {
        await reader.cancel();
        return new Response("Too large", { status: 413 });
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const eventId = await verifiedEventId(
      request.headers,
      bytes,
      settings.signingSecret,
    );
    if (!eventId) return new Response("Unauthorized", { status: 401 });
    let event: unknown;
    try {
      event = JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      );
    } catch {
      return new Response("Bad payload", { status: 400 });
    }
    // Other events are accepted and left alone, so Photon stops sending them.
    const message = textFrom(event, settings.projectId);
    if (message)
      await ctx.runMutation(internal.photon.receive, {
        eventHash: await digest(eventId),
        senderHash: await digest(message.sender),
        text: message.text,
        sentAt: message.sentAt,
      });
    return new Response(null, { status: 204 });
  }),
});
export default router;
