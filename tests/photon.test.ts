import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { verifiedEventId } from "../convex/lib/photonWebhook";
import { backend, viewpoint } from "./backend";

const PROJECT = "pho_prj_test";
const KEY = Buffer.from("a signing key for tests only");
const SECRET = `whsec_${KEY.toString("base64")}`;

const sign = (id: string, timestamp: string, body: string, key = KEY) =>
  "v1," +
  createHmac("sha256", key)
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64");

/** An iMessage as Photon's 2026-07-01 webhooks describe it. */
function received(text: string, from = "pho_usr_gran") {
  const at = "2026-12-31T01:00:00.000Z";
  const person = (id: string, kind: string, handle: string) => ({
    id,
    kind,
    handle,
    projectId: PROJECT,
    platform: "imessage",
    details: {},
    metadata: {},
  });
  return {
    id: "pho_evt_1",
    type: "message.received",
    apiVersion: "2026-07-01",
    source: "imessage.photon",
    timestamp: at,
    data: {
      projectId: PROJECT,
      object: {
        id: "pho_msg_1",
        projectId: PROJECT,
        platform: "imessage",
        status: "received",
        content: { type: "text", format: "plain", text } as object,
        space: {
          id: "pho_spc_1",
          projectId: PROJECT,
          platform: "imessage",
          kind: "direct",
          participantIds: [from],
          details: {},
          metadata: {},
        },
        sentBy: person(from, "human", "+14155550123"),
        receivedBy: person("pho_usr_line", "agent", "+14155550188"),
        timestamps: { receivedAt: at },
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
        metadata: {},
      },
    },
  };
}

/** A room whose owner can pair phones, and a way to deliver Photon's events. */
async function room() {
  const t = backend();
  const owner = t.withIdentity({ subject: "owner" });
  const ids = await owner.mutation(api.memories.start, {});
  let sent = 0;
  const deliver = async (
    event: object | string,
    {
      id = `pho_evt_${++sent}`,
      timestamp = String(Math.floor(Date.now() / 1000)),
      signature,
    }: { id?: string; timestamp?: string; signature?: string } = {},
  ) => {
    const body = typeof event === "string" ? event : JSON.stringify(event);
    const response = await t.fetch("/photon", {
      method: "POST",
      body,
      headers: {
        "webhook-id": id,
        "webhook-timestamp": timestamp,
        "webhook-signature": signature ?? sign(id, timestamp, body),
      },
    });
    return response.status;
  };
  const inbox = async () => await owner.query(api.photon.list, ids);
  const texts = async () =>
    (await inbox()).items.map(({ originalText }) => originalText);
  const pair = async (from?: string) =>
    await deliver(
      received(
        `AFTERIMAGE ${await owner.mutation(api.photon.pairCode, ids)}`,
        from,
      ),
    );
  return { t, owner, ids, deliver, inbox, texts, pair };
}

beforeEach(() => {
  vi.stubEnv("PHOTON_FREE_ACCESS_CONFIRMED", "true");
  vi.stubEnv("PHOTON_SIGNING_SECRET", SECRET);
  vi.stubEnv("PHOTON_PROJECT_ID", PROJECT);
});
afterEach(() => vi.unstubAllEnvs());

describe("Photon messages", () => {
  it("go from a paired phone to the inbox, and become a memory once approved", async () => {
    const { owner, ids, deliver, inbox, texts, pair } = await room();
    expect(await deliver(received("Before pairing"))).toBe(204);
    expect(await pair()).toBe(204);
    expect((await inbox()).pairs).toMatchObject([{ active: true }]);
    expect(await deliver(received("We danced here."))).toBe(204);
    expect(await deliver(received("Not family", "pho_usr_other"))).toBe(204);
    expect(await texts()).toEqual(["We danced here."]);

    await owner.mutation(api.photon.review, {
      id: (await inbox()).items[0]._id,
      approve: true,
      text: "We danced here.",
      memoryDate: "1998",
      ...viewpoint,
    });
    expect(await owner.query(api.memories.list, ids)).toMatchObject([
      { text: "We danced here.", memoryDate: "1998" },
    ]);
  });

  it("arrive once, however often Photon delivers them", async () => {
    const { deliver, texts, pair } = await room();
    await pair();
    await deliver(received("Once"), { id: "pho_evt_same" });
    await deliver(received("Once"), { id: "pho_evt_same" });
    expect(await texts()).toEqual(["Once"]);
  });

  it("stop once the pairing is removed", async () => {
    const { owner, deliver, inbox, texts, pair } = await room();
    await pair();
    await owner.mutation(api.photon.unpair, {
      id: (await inbox()).pairs[0]._id,
    });
    await deliver(received("Too late"));
    expect(await texts()).toEqual([]);
  });

  it("pair with a code only once", async () => {
    const { owner, ids, deliver, inbox } = await room();
    const code = await owner.mutation(api.photon.pairCode, ids);
    await deliver(received(` afterimage ${code}\n`));
    await deliver(received(`AFTERIMAGE ${code}`, "pho_usr_thief"));
    expect((await inbox()).pairs).toHaveLength(1);
  });

  it("are left alone when they are not a direct text to this project", async () => {
    const { deliver, texts, pair } = await room();
    await pair();
    const changed = (change: (event: ReturnType<typeof received>) => void) => {
      const event = received("Unwanted");
      change(event);
      return deliver(event);
    };
    for (const change of [
      (e) => (e.type = "message.updated"),
      (e) => (e.apiVersion = "2027-01-01"),
      (e) => (e.data.projectId = "pho_prj_other"),
      (e) => (e.data.object.platform = "sms"),
      (e) => (e.data.object.space.kind = "group"),
      (e) => (e.data.object.sentBy.kind = "agent"),
      (e) => (e.data.object.content = { type: "voice" }),
    ] satisfies ((event: ReturnType<typeof received>) => void)[])
      expect(await changed(change)).toBe(204);
    expect(await deliver({ type: "webhook.ping" })).toBe(204);
    expect(await texts()).toEqual([]);
  });

  it("are refused unless Photon signed them just now", async () => {
    const { deliver, texts, pair } = await room();
    await pair();
    const event = received("Forged");
    const body = JSON.stringify(event);
    const now = String(Math.floor(Date.now() / 1000));
    const old = String(Number(now) - 301);
    for (const headers of [
      { signature: sign("x", now, body, Buffer.from("another key")) },
      { signature: sign("another-event", now, body) },
      { signature: sign("x", now, body).replace("v1,", "v1a,") },
      { signature: "v1,not base64!" },
      { signature: "" },
      { timestamp: old },
      { timestamp: "soon" },
    ])
      expect(await deliver(event, { id: "x", ...headers })).toBe(401);
    expect(await texts()).toEqual([]);
  });

  it("need the whole setup", async () => {
    const { deliver, inbox } = await room();
    for (const name of [
      "PHOTON_FREE_ACCESS_CONFIRMED",
      "PHOTON_SIGNING_SECRET",
      "PHOTON_PROJECT_ID",
    ]) {
      const value = process.env[name];
      vi.stubEnv(name, "");
      expect(await deliver(received("Hello"))).toBe(503);
      expect((await inbox()).configured).toBe(false);
      vi.stubEnv(name, value);
    }
  });

  it("that cannot be read are refused", async () => {
    const { deliver } = await room();
    expect(await deliver("not json")).toBe(400);
  });
});

describe("a signature", () => {
  const body = new TextEncoder().encode('{"test": 2432232314}');
  const sentAt = 1614265330;
  // Made with the standardwebhooks package, version 1.4.2.
  const example = "v1,xm3N4+aKmqpsHqf2GrAK/g6ew7J0s6ILlNe44yY/l78=";
  const check = (signature: string) =>
    verifiedEventId(
      new Headers({
        "webhook-id": "msg_p5jXN8AQM9LWM0D4loKWxEek",
        "webhook-timestamp": String(sentAt),
        "webhook-signature": signature,
      }),
      body,
      "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
      sentAt * 1000,
    );

  it("made by the Standard Webhooks library is accepted", async () => {
    expect(await check(example)).toBe("msg_p5jXN8AQM9LWM0D4loKWxEek");
  });

  it("may stand beside the one of a secret that is being replaced", async () => {
    const other = sign("x", "1", "other");
    expect(await check(`${other} ${example}`)).toBeTruthy();
    expect(await check(other)).toBeNull();
  });
});
