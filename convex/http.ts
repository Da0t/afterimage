import { httpRouter } from "convex/server";
import { preflight, receive, send, sendShared } from "./assets";
import { httpAction, env } from "./_generated/server";
import { internal } from "./_generated/api";
import { digest } from "./photon";
import { z } from "zod";
import { photonConfigured, readPhotonV2 } from "./lib/photonWebhook";
const router = httpRouter();
router.route({ path: "/assets", method: "POST", handler: receive });
router.route({ path: "/assets", method: "OPTIONS", handler: preflight });
router.route({ pathPrefix: "/assets/", method: "GET", handler: send });
router.route({ pathPrefix: "/assets/", method: "OPTIONS", handler: preflight });
router.route({ path: "/shared", method: "POST", handler: sendShared });
router.route({ path: "/shared", method: "OPTIONS", handler: preflight });
const eventSchema = z.object({
  event: z.literal("messages"),
  space: z.object({ id: z.string().max(300), platform: z.literal("iMessage") }),
  message: z.object({
    id: z.string().max(300),
    direction: z.literal("inbound"),
    timestamp: z.string().max(100),
    sender: z.object({ id: z.string().max(300) }),
    content: z.object({
      type: z.literal("text"),
      text: z.string().min(1).max(20000),
    }),
  }),
});
router.route({
  path: "/photon",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    if (!photonConfigured(env))
      return new Response("Not configured", { status: 503 });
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
    let raw: string;
    try {
      raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return new Response("Invalid text encoding", { status: 400 });
    }
    if ((env.PHOTON_WEBHOOK_PROTOCOL ?? "v2") === "v2") {
      let item;
      try {
        item = readPhotonV2(
          raw,
          request.headers,
          env.PHOTON_SIGNING_SECRET!,
          env.PHOTON_PROJECT_ID!,
        );
      } catch {
        return new Response("Invalid webhook", { status: 400 });
      }
      if (!item) return new Response(null, { status: 204 });
      await ctx.runMutation(internal.photon.receive, {
        eventHash: await digest(env.PHOTON_PROJECT_ID + ":" + item.eventId),
        senderHash: await digest(item.sender),
        text: item.text,
        sentAt: item.sentAt,
      });
      return new Response(null, { status: 204 });
    }
    const timestamp = request.headers.get("x-spectrum-timestamp"),
      signature = request.headers.get("x-spectrum-signature"),
      webhook = request.headers.get("x-spectrum-webhook-id");
    if (
      webhook !== env.PHOTON_WEBHOOK_ID ||
      !timestamp ||
      !signature ||
      !/^[0-9]+$/.test(timestamp) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
      !/^v0=[a-f0-9]{64}$/.test(signature)
    )
      return new Response("Unauthorized", { status: 401 });
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.PHOTON_SIGNING_SECRET!),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const expected = Uint8Array.from(signature.slice(3).match(/../g)!, (hex) =>
      parseInt(hex, 16),
    );
    if (
      !(await crypto.subtle.verify(
        "HMAC",
        key,
        expected,
        new TextEncoder().encode(`v0:${timestamp}:${raw}`),
      ))
    )
      return new Response("Unauthorized", { status: 401 });
    let payload;
    try {
      payload = eventSchema.safeParse(JSON.parse(raw));
    } catch {
      return new Response("Bad payload", { status: 400 });
    }
    if (!payload.success) return new Response(null, { status: 204 });
    const { message, space } = payload.data;
    await ctx.runMutation(internal.photon.receive, {
      eventHash: await digest(webhook + ":" + message.id),
      senderHash: await digest(
        space.platform + ":" + space.id + ":" + message.sender.id,
      ),
      text: message.content.text,
      sentAt: message.timestamp,
    });
    return new Response(null, { status: 204 });
  }),
});
export default router;
