// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConvexProvider, type ConvexReactClient } from "convex/react";
import { getFunctionName } from "convex/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { RoomProvider } from "../room/room-context";

type RoomState = Parameters<typeof RoomProvider>[0]["value"];
import RecordMemory from "./record-memory";

const room = {
  workspaceId: "w1" as Id<"workspaces">,
  versionId: "v1" as Id<"worldVersions">,
};
const view = { camera: [0, 1, 2], target: [0, 1, 0], position: [0, 1, 0] };

/** A microphone that hands over a few bytes of sound when it stops. */
class FakeRecorder {
  static made: FakeRecorder[] = [];
  mimeType = "audio/webm;codecs=opus";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(public stream: MediaStream) {
    FakeRecorder.made.push(this);
  }
  start() {}
  stop() {
    this.ondataavailable?.({
      data: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3])], {
        type: this.mimeType,
      }),
    });
    this.onstop?.();
  }
}

let calls: { name: string; args: Record<string, unknown> }[];
let fail: boolean;
const client = {
  action: async (reference: unknown, args: Record<string, unknown>) => {
    calls.push({ name: getFunctionName(reference as never), args });
    if (fail) throw new Error("offline");
    return "r1";
  },
} as unknown as ConvexReactClient;

const opened: (string | null)[] = [];
let capture: () => typeof view | null;
const stop = vi.fn();

function show(disabled = false) {
  const state = {
    capture: () => capture(),
    openPanel: (panel: string | null) => opened.push(panel),
  } as unknown as RoomState;
  render(
    <ConvexProvider client={client}>
      <RoomProvider value={state}>
        <RecordMemory room={room} disabled={disabled} />
      </RoomProvider>
    </ConvexProvider>,
  );
}

beforeEach(() => {
  calls = [];
  fail = false;
  opened.length = 0;
  FakeRecorder.made = [];
  capture = () => view;
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop }] })),
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const record = () => screen.getByRole("button", { name: "Record a memory" });

test("records at the spot in view, keeps it, and opens the recordings", async () => {
  show();
  await act(async () => fireEvent.click(record()));
  const stopping = await screen.findByRole("button", { name: /Stop and save/ });
  await act(async () => fireEvent.click(stopping));

  expect(calls).toHaveLength(1);
  const [{ name, args }] = calls;
  expect(name).toBe("voiceProvider:upload");
  expect(args).toMatchObject({ ...room, ...view, mime: "audio/webm" });
  expect((args.bytes as ArrayBuffer).byteLength).toBe(7);
  expect(args.name).toMatch(/^Recording /);
  expect(opened).toEqual(["find"]);
  // The microphone is let go once the recording stops.
  expect(stop).toHaveBeenCalled();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(record()).toBeTruthy();
});

test("says how to allow the microphone when it is refused", async () => {
  vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValueOnce(
    new Error("denied"),
  );
  show();
  await act(async () => fireEvent.click(record()));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Allow the microphone to record here, or choose an audio file.",
  );
  expect(calls).toHaveLength(0);
  expect(opened).toEqual([]);
});

test("keeps the panel closed and says so when saving fails", async () => {
  fail = true;
  show();
  await act(async () => fireEvent.click(record()));
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: /Stop and save/ })),
  );
  expect(screen.getByRole("alert").textContent).toMatch(
    /Could not save this recording/,
  );
  expect(opened).toEqual([]);
});

test("needs a spot in view", async () => {
  capture = () => null;
  show();
  await act(async () => fireEvent.click(record()));
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: /Stop and save/ })),
  );
  expect(screen.getByRole("alert").textContent).toBe(
    "Click a spot in the room first.",
  );
  expect(calls).toHaveLength(0);
});

test("waits while the room is not on screen", () => {
  show(true);
  expect((record() as HTMLButtonElement).disabled).toBe(true);
});
