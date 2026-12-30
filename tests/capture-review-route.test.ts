import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/capture-review/route";

const mocks = vi.hoisted(() => ({
  withAuth: vi.fn(),
  fetchQuery: vi.fn(),
  reportFailure: vi.fn(),
}));
vi.mock("@workos-inc/authkit-nextjs", () => ({ withAuth: mocks.withAuth }));
vi.mock("convex/nextjs", () => ({ fetchQuery: mocks.fetchQuery }));
vi.mock("@/server/integrations/monitoring", () => ({
  reportFailure: mocks.reportFailure,
}));

const plan = { sourceCount: 12, era: "1998" };
async function review(body: unknown = plan, origin = "http://localhost") {
  const response = await POST(
    new Request("http://localhost/api/capture-review", {
      method: "POST",
      headers: { origin },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  const text = await response.text();
  return {
    status: response.status,
    data: text.startsWith("{") ? JSON.parse(text) : text,
  };
}

beforeEach(() => {
  for (const key of [
    "WORKOS_API_KEY",
    "WORKOS_CLIENT_ID",
    "WORKOS_COOKIE_PASSWORD",
    "WORKOS_REDIRECT_URI",
    "NEXT_PUBLIC_CONVEX_URL",
  ])
    vi.stubEnv(key, "test");
  mocks.withAuth.mockResolvedValue({ user: { id: "me" }, accessToken: "t" });
  mocks.fetchQuery.mockResolvedValue({ workspaceId: "w", versionId: "v" });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("reviews a plan for a signed-in member", async () => {
  const { status, data } = await review();
  expect(status).toBe(200);
  expect(data.guidance).toContain("Review overlap");
});

it("names what is missing, without reporting it as a failure", async () => {
  expect(await review("not json")).toMatchObject({
    status: 400,
    data: { error: "Choose a date group and 1 to 100 photos." },
  });
  expect((await review({ ...plan, sourceCount: 0 })).status).toBe(400);
  expect((await review(plan, "http://elsewhere")).status).toBe(403);

  mocks.fetchQuery.mockResolvedValue(null);
  expect(await review()).toMatchObject({
    status: 403,
    data: { error: "Create your private room first." },
  });
  mocks.withAuth.mockResolvedValue({ user: null });
  expect(await review()).toMatchObject({
    status: 401,
    data: { error: "Sign in first." },
  });
  vi.stubEnv("WORKOS_API_KEY", "");
  expect(await review()).toMatchObject({
    status: 503,
    data: { error: "Sign-in is not configured yet." },
  });
  expect(mocks.reportFailure).not.toHaveBeenCalled();
});

it("reports a real failure and does not blame sign-in", async () => {
  mocks.fetchQuery.mockRejectedValue(new Error("backend down"));
  expect(await review()).toMatchObject({
    status: 500,
    data: { error: "Could not review this capture. Try again." },
  });
  expect(mocks.reportFailure).toHaveBeenCalledExactlyOnceWith(
    "generation.failed",
  );
});
