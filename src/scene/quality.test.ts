import { describe, expect, it } from "vitest";
import { createQuality } from "./quality";

const run = (ms: number, frames: number, graphics = "Some GPU") => {
  const applied: number[] = [];
  const quality = createQuality(graphics, ({ pixels }) => applied.push(pixels));
  for (let i = 0; i < frames; i++) quality.drawn(i % 10 ? ms : 400);
  return { applied, quality };
};

describe("quality", () => {
  it("stays sharp on a fast device, whatever single frames do", () => {
    expect(run(16, 500).applied).toEqual([]);
  });
  it("goes down one step at a time on a slow one, and stops at the last", () => {
    expect(run(60, 30).applied).toEqual([1.25]);
    expect(run(60, 500).applied).toEqual([1.25, 1, 0.75]);
  });
  it("starts again for another scene", () => {
    const { applied, quality } = run(60, 30);
    quality.restart();
    expect(applied).toEqual([1.25, 1.5]);
  });
  it("starts at the last step without a graphics chip", () => {
    const { applied, quality } = run(60, 500, "ANGLE (Google, SwiftShader)");
    expect(applied).toEqual([]);
    expect(quality.current.pixels).toBe(0.75);
  });
});
