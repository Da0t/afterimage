import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from "vitest";
import { api, internal } from "../convex/_generated/api";
import { FAILURES, isFailure, reportFromAction } from "../convex/lib/failures";
import { backend, viewpoint } from "./backend";

/**
 * A stand-in for Sentry that keeps every byte it is sent. The real SDK runs
 * against it, so these tests see what would leave the server.
 */
const provider = vi.hoisted(() => ({ submit: vi.fn(), get: vi.fn() }));
vi.mock("assemblyai", () => ({
  AssemblyAI: class {
    files = { upload: async () => "https://files.example/secret-address" };
    transcripts = provider;
  },
}));

const SECRETS = {
  memory: "Grandma hid the letters behind the piano",
  person: "grandma@example.com",
  file: "IMG_private.jpg",
  token: "secret-token",
};
let server: Server;
let received: { url: string; headers: string; body: string }[] = [];

// One for all tests, because the SDK starts once in a process.
beforeAll(async () => {
  server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    received.push({
      url: request.url!,
      headers: JSON.stringify(request.headers),
      body,
    });
    response.end("{}");
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
});
afterAll(() => void server.close());
beforeEach(() => {
  received = [];
  const { port } = server.address() as AddressInfo;
  vi.stubEnv("SENTRY_DSN", `http://publickey@127.0.0.1:${port}/42`);
  vi.stubEnv("SENTRY_FREE_ACCESS_CONFIRMED", "true");
  // The reporter remembers what it sent, so each test gets a new one.
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

const reporter = () => import("@/server/integrations/monitoring");
async function send(body: unknown, headers: Record<string, string> = {}) {
  const { POST } = await import("@/app/api/monitoring/route");
  const text = JSON.stringify(body);
  const response = await POST(
    new Request("http://localhost/api/monitoring", {
      method: "POST",
      headers: {
        origin: "http://localhost",
        "content-length": String(text.length),
        cookie: `session=${SECRETS.token}`,
        "user-agent": SECRETS.person,
        referer: `http://localhost/join#${SECRETS.token}`,
        ...headers,
      },
      body: text,
    }),
  );
  return response.status;
}

/** The event in a report, after checking that the rest holds nothing else. */
function eventIn({ url, headers, body }: (typeof received)[number]) {
  for (const secret of Object.values(SECRETS))
    expect(url + headers + body).not.toContain(secret);
  const [envelope, item, event, ...rest] = body
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  expect(rest).toEqual([]);
  expect(item.type).toBe("event");
  return { envelope, event };
}
const eventOf = (code: string, reason: string) => ({
  message: code,
  level: "error",
  platform: "javascript",
  tags: { reason },
  fingerprint: [code, reason],
  event_id: expect.stringMatching(/^[0-9a-f]{32}$/),
  timestamp: expect.any(Number),
});

it("sends the allowed words and nothing about the person", async () => {
  expect(
    await send({
      code: "viewer.failed",
      reason: "scene-file",
      text: SECRETS.memory,
      file: SECRETS.file,
    }),
  ).toBe(202);
  expect(received).toHaveLength(1);
  const { event } = eventIn(received[0]);
  const { sdk, ...said } = event;
  expect(said).toEqual(eventOf("viewer.failed", "scene-file"));
  // The SDK names itself. That is about this app's code, not about a person.
  expect(sdk).toMatchObject({ name: "sentry.javascript.nextjs" });
  expect(Object.keys(sdk).sort()).toEqual([
    "integrations",
    "name",
    "packages",
    "version",
  ]);
});

it("drops what other code puts into the SDK", async () => {
  const { reportFailure } = await reporter();
  await reportFailure("upload.failed", "server");
  const Sentry = await import("@sentry/nextjs");
  Sentry.setUser({ email: SECRETS.person });
  Sentry.setExtra("note", SECRETS.memory);
  Sentry.addBreadcrumb({ message: SECRETS.file });
  Sentry.captureException(new Error(SECRETS.memory));
  Sentry.captureMessage(SECRETS.memory);
  await reportFailure("upload.failed", "save");
  expect(
    received.map((report) => eventIn(report).event.tags.reason),
  ).toEqual(["server", "save"]);
  const { sdk, ...said } = eventIn(received[1]).event;
  expect(sdk).toBeDefined();
  expect(said).toEqual(eventOf("upload.failed", "save"));
});

it("refuses reports in other words, from other sites, or too long", async () => {
  expect(await send({ code: SECRETS.memory, reason: "save" })).toBe(400);
  expect(await send({ code: "upload.failed", reason: SECRETS.memory })).toBe(400);
  expect(await send({ code: "toString", reason: "length" })).toBe(400);
  expect(await send(null)).toBe(400);
  const good = { code: "upload.failed", reason: "save" };
  expect(await send(good, { origin: "http://elsewhere" })).toBe(403);
  expect(await send({ ...good, text: "x".repeat(300) })).toBe(413);
  expect(received).toEqual([]);
});

it("sends one report of a kind at a time", async () => {
  const { reportFailure } = await reporter();
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    await reportFailure("viewer.failed", "no-graphics");
    await reportFailure("viewer.failed", "no-graphics");
    await reportFailure("viewer.failed", "graphics-lost");
    expect(received).toHaveLength(2);
    vi.setSystemTime(Date.now() + 11 * 60 * 1000);
    await reportFailure("viewer.failed", "no-graphics");
    expect(received).toHaveLength(3);
  } finally {
    vi.useRealTimers();
  }
});

it("stays silent until the free account is confirmed, and survives a bad address", async () => {
  const { reportFailure } = await reporter();
  vi.stubEnv("SENTRY_FREE_ACCESS_CONFIRMED", "");
  await reportFailure("viewer.failed", "no-graphics");
  vi.stubEnv("SENTRY_FREE_ACCESS_CONFIRMED", "true");
  await reportFromAction({}, "transcription.failed", "submit");
  for (const SENTRY_DSN of ["not an address", "http://key@127.0.0.1:1/42"])
    await reportFromAction(
      { SENTRY_DSN, SENTRY_FREE_ACCESS_CONFIRMED: "true" },
      "transcription.failed",
      "submit",
    );
  expect(received).toEqual([]);
});

it("knows every pair of words it offers", () => {
  for (const [code, reasons] of Object.entries(FAILURES))
    for (const reason of reasons) expect(isFailure(code, reason)).toBe(true);
});

it("reports a failed transcription and keeps the recording", async () => {
  vi.stubEnv("ASSEMBLYAI_API_KEY", SECRETS.token);
  vi.stubEnv("ASSEMBLYAI_FREE_ACCESS_CONFIRMED", "true");
  const t = backend();
  const owner = t.withIdentity({ subject: SECRETS.person });
  const room = await owner.mutation(api.memories.start, {});
  const id = await t.run(async (ctx) =>
    ctx.db.insert("recordings", {
      ...room,
      ...viewpoint,
      author: SECRETS.person,
      storageId: await ctx.storage.store(new Blob([SECRETS.memory])),
      mime: "audio/webm",
      name: SECRETS.file,
      status: "queued",
    }),
  );
  provider.submit.mockRejectedValue(new Error(SECRETS.memory));
  await t.action(internal.voiceProvider.submit, { id });
  await t.run((ctx) =>
    ctx.db.patch("recordings", id, { status: "processing", providerId: "p" }),
  );
  provider.get.mockResolvedValue({ status: "error", error: SECRETS.memory });
  await t.action(internal.voiceProvider.poll, { id });

  expect(received.map((report) => eventIn(report).event)).toEqual([
    eventOf("transcription.failed", "submit"),
    eventOf("transcription.failed", "result"),
  ]);
  expect(received[0].url).toBe(
    "/api/42/envelope/?sentry_version=7&sentry_key=publickey",
  );
  const { items } = await owner.query(api.voice.list, room);
  expect(items).toMatchObject([{ status: "blocked" }]);
  const { audio } = await t.run(async (ctx) => ({
    audio: await (await ctx.storage.get(
      (await ctx.db.get("recordings", id))!.storageId,
    ))!.text(),
  }));
  expect(audio).toBe(SECRETS.memory);
});

it("leaves out automated browsers, like the one that pictures each deployment", async () => {
  for (const agent of [
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "vercel-screenshot/1.0",
  ])
    expect(
      await send(
        { code: "viewer.failed", reason: "built-in-room" },
        { "user-agent": agent },
      ),
    ).toBe(204);
  // A person's browser still counts.
  expect(
    await send(
      { code: "viewer.failed", reason: "built-in-room" },
      {
        "user-agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      },
    ),
  ).toBe(202);
  await vi.waitFor(() => expect(received).toHaveLength(1));
  expect(eventIn(received[0]).event).toMatchObject({
    tags: { reason: "built-in-room" },
  });
});
