import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { day04 } from "./index.ts";
import { roundOf } from "./report.ts";
import { attempt, parse, part1, part2 } from "./solver.ts";

// Made-up barcodes, chosen so each needs a different program.
const list = "ryvryvr\n?o\nb?y??y\n?g?o?gb\n??\n";

test("reads one barcode per line", () => {
  expect(parse("r?\r\n\nvv\n")).toEqual(["r?", "vv"]);
});

test("rejects unknown colors", () => {
  expect(() => parse("rv\nrx")).toThrow('line 2: "x" is not a color');
});

test("reports the first two stripes that share an instruction but not a color", () => {
  expect(attempt("rgr", 1)).toEqual({ clash: [0, 1] });
  expect(attempt("r?gr?b", 3)).toEqual({ clash: [2, 5] });
  expect(attempt("r?gr??", 3)).toEqual({ program: "r?g" });
});

test("finds the shortest program for each barcode", () => {
  const { steps, answer } = record(part1, parse(list));
  const programs = steps.filter((step) => step.program !== null).map((step) => step.program);
  expect(programs).toEqual(["ryv", "o", "b?y", "?gbo", "?"]);
  expect(answer).toBe(3 + 1 + 3 + 4 + 1);
});

test("tries every period up to the answer", () => {
  const { steps } = record(part1, parse("?g?o?gb"));
  expect(steps.map((step) => step.period)).toEqual([1, 2, 3, 4]);
  expect(steps.slice(0, -1).every((step) => step.clash !== null)).toBe(true);
});

test("falls back on the barcode's own length", () => {
  expect(solve(part1, parse("rogb"))).toBe(4);
});

test("joins the lines into one barcode in part 2", () => {
  expect(solve(part2, parse(list))).toBe(solve(part1, parse(list.replace(/\n/g, ""))));
  expect(solve(part2, parse("ry\nvr\nyv\n?y"))).toBe(3);
});

test("finds a clash only from the second round on", () => {
  for (const step of record(part2, parse(day04.sample())).steps) {
    if (step.clash) expect(roundOf(step.clash[1], step.period)).toBeGreaterThanOrEqual(2);
  }
});

test("solves its generated sample", () => {
  expect(solve(part1, parse(day04.sample()))).toBe(9824);
  expect(solve(part2, parse(day04.sample()))).toBe(1500);
});

test("reports the programs by length and rewinds", () => {
  const { steps } = record(part1, parse(list));
  const report = day04.reporter(steps, 0);
  expect(report(steps.length).rows.map((row) => row.value)).toEqual([2, 0, 2, 1, 0, 0, 0, 0]);
  expect(report(steps.length).detail).toBe("Prints with ?, 12 instructions in total");
  expect(report(1).detail).toBe("Stripes 1 and 2 share instruction 1 but read red and yellow");
  expect(report(0).detail).toBe("No barcode reprinted yet");
});

test("reports the rejected periods by round in part 2", () => {
  const { steps } = record(part2, parse("ry\nvr\nyv\n?y"));
  const report = day04.reporter(steps, 1);
  expect(report(steps.length).phase).toBe("Shortest program found: 3 instructions");
  expect(report(steps.length).rows.map((row) => row.value)).toEqual([2, 0, 0, 0]);
});
