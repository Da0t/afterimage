import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import { reconstructionCommand, reconstructionReport } from "./reconstruction";

it("passes spaces, apostrophes and shell-looking names as literal folder arguments", () => {
  const photos = "/tmp/Gran's room $(printf CHANGED)";
  const output = '/tmp/room `printf CHANGED` result';
  const command = reconstructionCommand(photos, output);
  // Parse as arguments only; this never starts Python or a reconstruction.
  const result = execFileSync("sh", ["-c", `set -- ${command}; printf '%s\\n' "$3" "$4"`], { encoding: "utf8" });
  expect(result.trim().split("\n")).toEqual([photos, output]);
  expect(command).toContain("--splat-steps 1000");
  expect(reconstructionCommand("/photos", "/new-output", true)).toContain("--splat-minutes 15");
});
it("refuses ambiguous, multiline and reused folder paths", () => {
  for (const photos of ["~/Pictures", "relative/photos", "/photos\n", "/photos\0extra"])
    expect(() => reconstructionCommand(photos, "/out")).toThrow();
  expect(() => reconstructionCommand("/photos/", "/photos")).toThrow("new output folder");
});
const report = {
  summary: { usedPhotos: 1, totalPhotos: 2, verdict: "partial", advice: ["More overlap"], directionsPhotographedPercent: 33 },
  photos: [{ photo: "used.jpg", used: true }, { photo: "unused.jpg", used: false, reason: "Blank wall" }],
  splat: { status: "ready", detail: "Stopped at the time limit", steps: 1000, splats: 2000 },
};
it("accepts measured outcomes without treating training success as complete coverage", () => {
  expect(reconstructionReport.parse(report).summary.verdict).toBe("partial");
  expect(reconstructionReport.parse(report).splat?.detail).toContain("time limit");
  expect(reconstructionReport.safeParse({ ...report, summary: { ...report.summary, usedPhotos: 2 } }).success).toBe(false);
  expect(reconstructionReport.safeParse({ ...report, summary: { ...report.summary, totalPhotos: 1000 } }).success).toBe(false);
});

it("accepts a room built from one photo", () => {
  const single = { summary: { usedPhotos: 1, totalPhotos: 2, verdict: "single photo", advice: [] },
    photos: [{ photo: "a.jpg", used: true }, { photo: "b.jpg", used: false, reason: "Single-photo mode uses one photo." }],
    splat: { status: "ready", detail: "room.spz", steps: 0, splats: 10 } };
  expect(reconstructionReport.parse(single).summary.verdict).toBe("single photo");
});
