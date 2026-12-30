import { describe, it, expect } from "vitest";
import { isViewFile, MAX_FILE_BYTES, validateScene } from "./limits";
describe("local scene validation", () => {
  it("accepts SPZ only within limits", () => {
    expect(validateScene({ name: "room.SPZ", size: 100 })).toBeNull();
    expect(validateScene({ name: "room.jpg", size: 100 })).toBeTruthy();
    expect(validateScene({ name: "room.spz", size: 0 })).toBeTruthy();
    expect(
      validateScene({ name: "room.spz", size: MAX_FILE_BYTES + 1 }),
    ).toBeTruthy();
  });
  it("tells a starting view from a scene", () => {
    expect(isViewFile({ name: "view.json" })).toBe(true);
    expect(isViewFile({ name: "room.room.json" })).toBe(false);
    expect(isViewFile({ name: "review.json" })).toBe(false);
  });
});
