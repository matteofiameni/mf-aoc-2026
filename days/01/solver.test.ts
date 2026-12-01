import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { colorOf } from "./color.ts";
import { day01 } from "./index.ts";
import { parse, part1, part2 } from "./solver.ts";

test("multiplies the three most frequent IDs", () => {
  expect(solve(part1, parse("5\n2\n5\n3\n2\n5\n2\n5\n3\n7\n"))).toBe(30);
});

test("multiplies the three least frequent IDs", () => {
  expect(solve(part2, parse("5\n5\n5\n5\n2\n2\n2\n3\n3\n7\n"))).toBe(42);
});

test("accepts Windows line endings", () => {
  expect(parse("1\r\n2\r\n")).toEqual([1, 2]);
});

test("rejects malformed IDs", () => {
  expect(() => parse("1\nx\n")).toThrow("not a container ID");
});

test("rejects a tie for third place", () => {
  expect(() => solve(part2, [1, 2, 2, 3, 3, 3, 4, 4, 4])).toThrow("tied");
  expect(() => solve(part1, [1, 1, 1, 2, 2, 3, 4])).toThrow("tied");
});

test("rejects fewer than three IDs", () => {
  expect(() => solve(part1, [1, 1, 2])).toThrow("three different");
});

test("solves its generated sample", () => {
  expect(solve(part1, parse(day01.sample()))).toBe(246 * 582 * 851);
  expect(solve(part2, parse(day01.sample()))).toBe(173 * 439 * 907);
});

test("colors depend only on the ID", () => {
  expect(colorOf(630)).toBe("#aa5500");
  expect(colorOf(100)).toBe("#1c0000");
});

test("reports the ranking and rewinds", () => {
  const { steps } = record(part1, parse("5\n2\n5\n3\n2\n5\n"));
  const report = day01.reporter(steps, 0);
  expect(report(steps.length).detail).toBe("5 × 2 × 3 = 30");
  expect(report(1).rows.map((row) => row.label)).toEqual(["5"]);
});
