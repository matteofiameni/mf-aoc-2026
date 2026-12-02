import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { day02 } from "./index.ts";
import { distance, parse, part1, part2 } from "./solver.ts";

test("measures the distance to the next waypoint of a color", () => {
  expect(distance(0, 1)).toBe(1);
  expect(distance(0, 0)).toBe(6);
  expect(distance(5, 4)).toBe(5);
});

test("walks a program from red", () => {
  expect(solve(part1, parse("obbvb"))).toBe(16);
  expect(solve(part1, parse("roygbv"))).toBe(11);
  expect(solve(part1, parse("vbgyor"))).toBe(30);
  expect(solve(part1, parse("vvvvvv"))).toBe(35);
});

test("ignores line breaks", () => {
  expect(parse("ro\r\nyg\n")).toEqual([0, 1, 2, 3]);
});

test("rejects unknown colors", () => {
  expect(() => parse("rox")).toThrow("not a waypoint color");
});

test("solves its generated sample", () => {
  expect(solve(part1, parse(day02.sample()))).toBe(402);
  expect(solve(part2, parse(day02.sample()))).toBe(715);
});

test("reports the distance per color and rewinds", () => {
  const { steps } = record(part1, parse("obbvb"));
  const report = day02.reporter(steps, 0);
  expect(report(steps.length).detail).toBe("Violet to blue: 5 steps, 16 in total");
  expect(report(steps.length).rows.find((row) => row.label === "blue")?.value).toBe(14);
  expect(report(1).rows.find((row) => row.label === "orange")?.value).toBe(1);
  expect(report(0).detail).toBe("The robot starts on a red waypoint");
});

test("rearranges a program for the longest moves", () => {
  expect(solve(part2, parse("rybryb"))).toBe(32);
  expect(solve(part2, parse("vrvbvg"))).toBe(33);
  expect(solve(part2, parse("groovyyoyo"))).toBe(55);
  expect(solve(part2, parse("roygbvroygbvroygbv"))).toBe(103);
});

test("uses every instruction once in the rearranged order", () => {
  const { steps } = record(part2, parse("rybryb"));
  expect(steps.map((step) => "roygbv"[step.to]).join("")).toBe("rrbbyy");
});

test("reports the instructions left in part 2", () => {
  const { steps } = record(part2, parse("rybryb"));
  const report = day02.reporter(steps, 1);
  expect(report(0).rows.map((row) => row.value)).toEqual([2, 0, 2, 0, 2, 0]);
  expect(report(3).rows.map((row) => row.value)).toEqual([0, 0, 2, 0, 1, 0]);
  expect(report(steps.length).detail).toBe("Yellow to yellow: 6 steps, 32 in total");
});
