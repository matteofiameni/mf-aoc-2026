import { expect, test } from "bun:test";
import { record, solve } from "../engine/run.ts";
import { areas } from "../site/plant/areas.ts";
import { days } from "./index.ts";

test("every day has its own area", () => {
  const numbers = days.map((day) => day.number);
  expect(new Set(numbers).size).toBe(days.length);
  for (const number of numbers) expect(areas[number - 1]).toBeDefined();
});

for (const day of days) {
  test(`day ${day.number} fits the player`, () => {
    expect(day.goals.length).toBe(day.parts.length);
    expect(day.parts.length).toBeLessThanOrEqual(day.stars);
    day.parts.forEach((part, i) => {
      const input = day.parse(day.sample());
      const { steps, answer } = record(part, input);
      expect(solve(part, input)).toBe(answer);
      const report = day.reporter(steps, i);
      for (const step of [0, Math.floor(steps.length / 2), steps.length]) {
        for (const { share } of report(step).rows) {
          if (share === undefined) continue;
          expect(share).toBeGreaterThanOrEqual(0);
          expect(share).toBeLessThanOrEqual(1);
        }
      }
    });
  });
}
