import { describe, it, expect } from "vitest";
import { validateScene, clampPosition, MAX_FILE_BYTES } from "./limits";
describe("local scene validation", () => {
  it("accepts SPZ only within limits", () => {
    expect(validateScene({ name: "room.SPZ", size: 100 })).toBeNull();
    expect(validateScene({ name: "room.jpg", size: 100 })).toBeTruthy();
    expect(validateScene({ name: "room.spz", size: 0 })).toBeTruthy();
    expect(
      validateScene({ name: "room.spz", size: MAX_FILE_BYTES + 1 }),
    ).toBeTruthy();
  });
  it("bounds camera movement", () => {
    expect(clampPosition(20)).toBe(12);
    expect(clampPosition(-20)).toBe(-12);
    expect(clampPosition(2)).toBe(2);
  });
});
