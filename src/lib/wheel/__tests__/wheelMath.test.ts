import { describe, expect, it } from "vitest";
import { WHEEL_PRIZES } from "../prizes";
import {
  calculateTargetRotation,
  easeOutQuint,
  getSegmentAtPointer,
  normalizeAngle,
} from "../wheelMath";

describe("WHEEL_PRIZES", () => {
  it("contains exactly the 4 required promotional segments with distinct colors", () => {
    expect(WHEEL_PRIZES).toHaveLength(4);
    expect(WHEEL_PRIZES.map((p) => p.label)).toEqual([
      "Bonus Cash",
      "Free Spins",
      "Deposit Match Bonus",
      "Mystery Reward",
    ]);

    const uniqueColors = new Set(WHEEL_PRIZES.map((p) => p.colorStart));
    expect(uniqueColors.size).toBe(4);
  });
});

describe("wheelMath", () => {
  it("lands accurately inside the target segment for all indices and jitter values", () => {
    const startAngles = [0, 33, 145, 290, 725];
    const jitterRatios = [-1, -0.5, 0, 0.5, 1];

    for (let targetIdx = 0; targetIdx < WHEEL_PRIZES.length; targetIdx++) {
      for (const startAngle of startAngles) {
        for (const jitterRatio of jitterRatios) {
          const target = calculateTargetRotation({
            currentRotation: startAngle,
            targetSegmentIndex: targetIdx,
            fullSpins: 6,
            jitterRatio,
          });

          expect(target).toBeGreaterThanOrEqual(startAngle + 6 * 360);
          expect(getSegmentAtPointer(target)).toBe(targetIdx);
        }
      }
    }
  });

  it("normalizes negative and >360 angles into [0, 360)", () => {
    expect(normalizeAngle(-90)).toBe(270);
    expect(normalizeAngle(450)).toBe(90);
    expect(normalizeAngle(0)).toBe(0);
  });

  it("evaluates quintic ease-out smoothly within [0, 1]", () => {
    expect(easeOutQuint(0)).toBe(0);
    expect(easeOutQuint(1)).toBe(1);
    expect(easeOutQuint(0.5)).toBeGreaterThan(0.9);
  });
});
