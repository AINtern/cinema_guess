import { describe, expect, it } from "vitest";
import { calculateScore } from "./scoring";

describe("calculateScore", () => {
  it.each([0, 0.5, 1])("awards 1000 for an exact answer at %s", (position) => {
    expect(calculateScore(position, position)).toBe(1000);
  });

  it.each([
    [0, 1], [1, 0], [0, 0.5], [1, 0.5],
  ])("awards 0 for the furthest possible guess %s when the answer is %s", (guess, actual) => {
    // At maximum distance the normalized error is 1, so the curve reaches zero.
    expect(calculateScore(guess, actual)).toBe(0);
  });

  it("clamps an error larger than the maximum to zero points", () => {
    expect(calculateScore(2, 0)).toBe(0);
    expect(calculateScore(-1, 1)).toBe(0);
  });

  it("uses the exponential curve for intermediate errors", () => {
    // Error 0.5 on the normalized curve yields approximately 182.43 points.
    expect(calculateScore(0.5, 0)).toBe(182);
    expect(calculateScore(0.25, 0.5)).toBe(182);
    // Error 1/3 yields approximately 334.76 points.
    expect(calculateScore(1, 0.75)).toBe(335);
  });

  it.each([1800, 10800])("scores the same relative positions for a %s-second film", (runtime) => {
    // The API divides both timestamps by runtime before calling calculateScore.
    expect(calculateScore((runtime / 4) / runtime, (runtime / 2) / runtime)).toBe(182);
  });

  it("returns an integer between 0 and 1000 for valid positions", () => {
    for (let actual = 0; actual <= 100; actual++) {
      for (let guess = 0; guess <= 100; guess++) {
        const score = calculateScore(guess / 100, actual / 100);
        expect(Number.isInteger(score)).toBe(true);
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(1000);
      }
    }
  });
});
