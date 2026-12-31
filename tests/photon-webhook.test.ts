import { expect, it } from "vitest";
import { Webhook } from "standardwebhooks";
import { photonConfigured, readPhotonV2 } from "../convex/lib/photonWebhook";
const secret = "whsec_" + Buffer.from("Afterimage local signing exercise only").toString("base64");
function signed(projectId = "project", type = "message.received", kind = "human") {
  const event = { id: "event", type, apiVersion: "2026-07-01", source: "imessage.photon", data: {
    projectId, object: { id: "message", projectId, platform: "imessage", status: "received",
      space: { id: "space", projectId, kind: "direct" }, sentBy: { id: "sender", projectId, kind },
      content: { type: "text", text: "A synthetic contribution" },
      timestamps: { receivedAt: "2026-07-01T12:00:00Z" },
    },
  } };
  const raw = JSON.stringify(event); const now = new Date();
  const headers = new Headers({
    "webhook-id": event.id,
    "webhook-timestamp": String(Math.floor(now.getTime() / 1000)),
    "webhook-signature": new Webhook(secret).sign(event.id, now, raw),
  });
  return { raw, headers };
}
it("accepts only verified, matching-project human text", () => {
  const { raw, headers } = signed();
  expect(readPhotonV2(raw, headers, secret, "project")).toMatchObject({
    eventId: "event", text: "A synthetic contribution", sender: "project:imessage:space:sender",
  });
  const agent = signed("project", "message.received", "agent");
  expect(readPhotonV2(agent.raw, agent.headers, secret, "project")).toBeNull();
  const other = signed("another-project");
  expect(() => readPhotonV2(other.raw, other.headers, secret, "project")).toThrow("Project mismatch");
});
it("rejects tampering and header mismatch; acknowledges unsupported signed events", () => {
  const { raw, headers } = signed();
  expect(() => readPhotonV2(raw.replace("synthetic", "modified"), headers, secret, "project")).toThrow();
  headers.set("webhook-id", "different-event");
  expect(() => readPhotonV2(raw, headers, secret, "project")).toThrow();
  const unknown = signed("project", "future.event");
  expect(readPhotonV2(unknown.raw, unknown.headers, secret, "project")).toBeNull();
});
it("requires explicit legacy selection and keeps disabled integrations off", () => {
  expect(photonConfigured({ PHOTON_SIGNING_SECRET: secret, PHOTON_WEBHOOK_ID: "legacy", PHOTON_FREE_ACCESS_CONFIRMED: "true" })).toBe(false);
  expect(photonConfigured({ PHOTON_SIGNING_SECRET: secret, PHOTON_PROJECT_ID: "project", PHOTON_FREE_ACCESS_CONFIRMED: "false" })).toBe(false);
});
