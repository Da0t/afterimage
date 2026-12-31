import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { backend, viewpoint } from "./backend";
const provider = vi.hoisted(() => ({
  upload: vi.fn(async () => "https://example.invalid/private-audio"),
  submit: vi.fn(async () => ({ id: "operation" })),
  get: vi.fn(async () => ({ status: "completed", text: "Original spoken recollection" })),
}));
vi.mock("assemblyai", () => ({ AssemblyAI: class {
  files = { upload: provider.upload };
  transcripts = { submit: provider.submit, get: provider.get };
} }));
beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks();
  vi.stubEnv("ASSEMBLYAI_API_KEY", "synthetic-test-key");
  vi.stubEnv("ASSEMBLYAI_FREE_ACCESS_CONFIRMED", "true");
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
async function fixture() {
  const t = backend(); const owner = t.withIdentity({ subject: "owner" });
  const room = await owner.mutation(api.memories.start, {});
  const bytes = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 65, 86, 69]).buffer;
  const id = await owner.action(api.voiceProvider.upload, {
    ...room, ...viewpoint, bytes, mime: "audio/wav", name: "synthetic.wav",
  });
  return { t, owner, room, id };
}
it("stores the original privately and never submits it without approval", async () => {
  const { t, owner, room, id } = await fixture();
  expect((await owner.query(api.voice.list, room)).items[0].status).toBe("stored");
  expect(provider.submit).not.toHaveBeenCalled();
  await expect(t.action(api.voiceProvider.download, { id })).rejects.toThrow("Sign in required");
  await expect(t.withIdentity({ subject: "outsider" }).action(api.voiceProvider.download, { id }))
    .rejects.toThrow("Room unavailable");
  await expect(owner.mutation(api.voice.transcribe, { id, consent: false }))
    .rejects.toThrow("approval required");
  expect(provider.upload).not.toHaveBeenCalled();
});
it("polls the saved provider operation and preserves original versus edited text", async () => {
  const { t, owner, room, id } = await fixture();
  await owner.mutation(api.voice.transcribe, { id, consent: true });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(provider.submit).toHaveBeenCalledTimes(1);
  expect(provider.get).toHaveBeenCalledWith("operation");
  await owner.mutation(api.voice.editTranscript, { id, text: "Corrected wording" });
  expect((await owner.query(api.voice.list, room)).items[0]).toMatchObject({
    status: "ready", originalTranscript: "Original spoken recollection", editedTranscript: "Corrected wording",
  });
});
it("blocks blind resubmission after an unknown submission outcome", async () => {
  const { t, owner, room, id } = await fixture();
  provider.submit.mockRejectedValueOnce(new Error("connection lost after submission"));
  await owner.mutation(api.voice.transcribe, { id, consent: true });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect((await owner.query(api.voice.list, room)).items[0].status).toBe("blocked");
  await expect(owner.mutation(api.voice.transcribe, { id, consent: true }))
    .rejects.toThrow("unknown result");
  expect(provider.submit).toHaveBeenCalledTimes(1);
});
