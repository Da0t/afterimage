import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FunctionReference } from "convex/server";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import type { Capture } from "../convex/lib/capture";
import { backend } from "./backend";
import { capture } from "./photos";

/**
 * The routes, the Mastra workflow and the backend functions together. Only
 * sign-in is a stand-in, and the token is the name of the person.
 */
const mocks = vi.hoisted(() => ({
  withAuth: vi.fn(),
  fetchQuery: vi.fn(),
  fetchMutation: vi.fn(),
  reportFailure: vi.fn(),
}));
vi.mock("@workos-inc/authkit-nextjs", () => ({ withAuth: mocks.withAuth }));
vi.mock("convex/nextjs", () => ({
  fetchQuery: mocks.fetchQuery,
  fetchMutation: mocks.fetchMutation,
}));
vi.mock("@/server/integrations/monitoring", () => ({
  reportFailure: mocks.reportFailure,
}));

let t: ReturnType<typeof backend>;
let workspaceId: Id<"workspaces">;
const as = (subject: string) => t.withIdentity({ subject });
const signIn = (name: string | null) =>
  mocks.withAuth.mockResolvedValue(
    name ? { user: { id: name }, accessToken: name } : { user: null },
  );
const list = (who = "owner") =>
  as(who).query(api.captureReviews.list, { workspaceId });

async function post(path: string, body: unknown, origin = "http://localhost") {
  const request = new Request(`http://localhost/api/capture-review${path}`, {
    method: "POST",
    headers: { origin },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const response = path
    ? await (await import("@/app/api/capture-review/[id]/route")).POST(
        request,
        { params: Promise.resolve({ id: path.slice(1) }) },
      )
    : await (await import("@/app/api/capture-review/route")).POST(request);
  const text = await response.text();
  return {
    status: response.status,
    data: text.startsWith("{") ? JSON.parse(text) : text,
  };
}
const check = (set: Capture = capture(), origin?: string) =>
  post("", { workspaceId, capture: set }, origin);
const decide = (id: string, approved: boolean) => post(`/${id}`, { approved });
/** Everything the server held in memory is gone, as after a restart. */
const restart = () => vi.resetModules();

beforeEach(async () => {
  for (const key of [
    "WORKOS_API_KEY",
    "WORKOS_CLIENT_ID",
    "WORKOS_COOKIE_PASSWORD",
    "WORKOS_REDIRECT_URI",
    "NEXT_PUBLIC_CONVEX_URL",
  ])
    vi.stubEnv(key, "test");
  t = backend();
  type Options = { token: string };
  mocks.fetchQuery.mockImplementation(
    (name: FunctionReference<"query">, args: object, { token }: Options) =>
      as(token).query(name, args),
  );
  mocks.fetchMutation.mockImplementation(
    (name: FunctionReference<"mutation">, args: object, { token }: Options) =>
      as(token).mutation(name, args),
  );
  ({ workspaceId } = await as("owner").mutation(api.memories.start, {}));
  for (const role of ["editor", "viewer"] as const)
    await t.run((ctx) =>
      ctx.db.insert("memberships", { workspaceId, subject: role, role }),
    );
  // Everyone here has a room of their own too, which must not be used instead.
  for (const person of ["editor", "viewer", "outsider"])
    await as(person).mutation(api.memories.start, {});
  signIn("owner");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("waits for the owner and continues after a restart", async () => {
  signIn("editor");
  await as("editor").mutation(api.members.rename, { name: "Grandma" });
  const { status, data } = await check(capture(12));
  expect(status).toBe(200);
  expect(data).toMatchObject({ waiting: true, findings: [{ code: "few" }] });
  const [review] = await list();
  expect(review).toMatchObject({
    status: "awaiting-approval",
    approximateDate: "December 2026",
    photoCount: 12,
    findings: data.findings,
    requestedBy: "Grandma",
    canDecide: true,
  });

  restart();
  signIn("owner");
  expect(await decide(review._id, true)).toMatchObject({
    status: 200,
    data: { outcome: "approved" },
  });
  expect(await list()).toMatchObject([{ status: "ready", canDecide: false }]);
  const saved = await t.run((ctx) => ctx.db.get("generationJobs", review._id));
  expect(saved).toMatchObject({
    approvedBy: "owner",
    approvedAt: expect.any(Number),
  });
  // A decision counts once.
  expect(await decide(review._id, false)).toMatchObject({
    status: 403,
    data: { error: "This was already decided." },
  });
  expect(mocks.reportFailure).not.toHaveBeenCalled();
});

it("asks about a mixed set and lets the owner turn it down", async () => {
  const mixed = capture(24, (n) =>
    n < 10 ? { takenAt: `1998-07-04T10:${n + 10}` } : {},
  );
  expect((await check(mixed)).data.findings).toMatchObject([
    { code: "mixed-dates" },
  ]);
  const [review] = await list();
  expect(await decide(review._id, false)).toMatchObject({
    data: { outcome: "declined" },
  });
  expect(await list()).toMatchObject([{ status: "cancelled" }]);
  // Asking again starts over in place of the old answer.
  await check(mixed);
  const again = await list();
  expect(again).toMatchObject([{ status: "awaiting-approval" }]);
  expect(again[0]._id).not.toBe(review._id);
});

it("sends a hopeless set back without asking anyone", async () => {
  const { status, data } = await check(capture(5));
  expect(status).toBe(200);
  expect(data).toMatchObject({ waiting: false, findings: [{ code: "too-few" }] });
  expect(await list()).toEqual([]);
  await expect(
    as("editor").mutation(api.captureReviews.request, {
      workspaceId,
      capture: capture(5),
    }),
  ).rejects.toThrow("too few");
});

it("keeps one request for the same photos", async () => {
  await check();
  const { photos, ...rest } = capture();
  await check({ ...rest, photos: photos.reverse() });
  expect(await list()).toHaveLength(1);
});

it("lets only the owner decide, and only members who can add see a set", async () => {
  signIn("editor");
  await check();
  const [review] = await list("editor");
  expect(review).toMatchObject({ canDecide: false, canRemove: true });
  expect(await decide(review._id, true)).toMatchObject({
    status: 403,
    data: { error: "Owner permission required" },
  });
  await expect(
    as("editor").mutation(api.captureReviews.decide, {
      reviewId: review._id,
      approved: true,
    }),
  ).rejects.toThrow("Owner permission required");

  expect(await list("viewer")).toEqual([]);
  signIn("viewer");
  expect(await check()).toMatchObject({
    status: 403,
    data: { error: "Editing permission required" },
  });
  await expect(list("outsider")).rejects.toThrow("Room unavailable");
  signIn("outsider");
  for (const answer of [await check(), await decide(review._id, true)])
    expect(answer).toMatchObject({
      status: 403,
      data: { error: "Room unavailable" },
    });
  await expect(
    as("viewer").mutation(api.captureReviews.remove, { reviewId: review._id }),
  ).rejects.toThrow("Editing permission required");
  await as("editor").mutation(api.captureReviews.remove, {
    reviewId: review._id,
  });
  expect(await list()).toEqual([]);
  expect(mocks.reportFailure).not.toHaveBeenCalled();
});

it("names what is missing, without reporting it as a failure", async () => {
  const unreadable = "Choose 1 to 100 photos and say when they were taken.";
  for (const body of ["not json", {}, { capture: capture(0) }])
    expect(await post("", body)).toMatchObject({
      status: 400,
      data: { error: unreadable },
    });
  expect((await check(capture(), "http://elsewhere")).status).toBe(403);
  signIn("stranger");
  expect(await post("", { capture: capture() })).toMatchObject({
    status: 403,
    data: { error: "Create your private room first." },
  });
  signIn(null);
  expect(await check()).toMatchObject({
    status: 401,
    data: { error: "Sign in first." },
  });
  vi.stubEnv("WORKOS_API_KEY", "");
  expect(await check()).toMatchObject({
    status: 503,
    data: { error: "Sign-in is not configured yet." },
  });
  expect(mocks.reportFailure).not.toHaveBeenCalled();
});

it("reports a real failure and does not blame the person", async () => {
  await check();
  const [review] = await list();
  mocks.fetchMutation.mockRejectedValue(new Error("backend down"));
  expect(await check()).toMatchObject({
    status: 500,
    data: { error: "Could not check these photos. Try again." },
  });
  expect(await decide(review._id, true)).toMatchObject({
    status: 500,
    data: { error: "Could not save this decision. Try again." },
  });
  expect(mocks.reportFailure.mock.calls).toEqual([
    ["capture-review.failed", "check"],
    ["capture-review.failed", "decision"],
  ]);
  // Nothing was lost, so the owner can decide again.
  expect(await list()).toMatchObject([{ canDecide: true }]);
});
