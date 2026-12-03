import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { day03 } from "./index.ts";
import { corners, parse, part1, part2 } from "./solver.ts";
import { sizeOf } from "./size.ts";

const full = (side: number) => Array.from({ length: side }, () => "#".repeat(side)).join("\n");

test("reads trees row by row", () => {
  const forest = parse(".#\r\n#.\n");
  expect(forest.rows).toBe(2);
  expect(forest.trees).toEqual([{ row: 0, col: 1 }, { row: 1, col: 0 }]);
});

test("rejects unknown cells and ragged rows", () => {
  expect(() => parse("#x")).toThrow("neither a tree nor ground");
  expect(() => parse("##\n#")).toThrow("row 2 has 1 cells instead of 2");
});

test("turns the owning edge a quarter clockwise", () => {
  expect(corners({ row: 0, col: 1, dr: 1, dc: 2 })).toEqual([[0, 1], [1, 3], [3, 2], [2, 0]]);
});

test("counts grid-aligned squares", () => {
  expect(solve(part1, parse("#..#\n....\n....\n#..#"))).toBe(1);
  expect(solve(part1, parse("##.\n##.\n..."))).toBe(1);
  expect(solve(part1, parse("#.#\n...\n#.."))).toBe(0);
  // An n × n block holds (n − d)² squares of each side d.
  expect(solve(part1, parse(full(4)))).toBe(9 + 4 + 1);
  expect(solve(part1, parse(full(6)))).toBe(25 + 16 + 9 + 4 + 1);
});

test("counts squares at any rotation", () => {
  expect(solve(part2, parse(".#.\n#.#\n.#."))).toBe(1);
  expect(solve(part2, parse("..#.\n#...\n...#\n.#.."))).toBe(1);
  expect(solve(part1, parse("..#.\n#...\n...#\n.#.."))).toBe(0);
  // Side vector (a, b) fits n − a − b times in each direction of an n × n block.
  const tilted = (n: number) => {
    let total = 0;
    for (let a = 1; a < n; a++) for (let b = 0; a + b < n; b++) total += (n - a - b) ** 2;
    return total;
  };
  expect(solve(part2, parse(full(5)))).toBe(tilted(5));
  expect(solve(part2, parse(full(7)))).toBe(tilted(7));
});

test("finds every square once, from its owning corner", () => {
  const forest = parse(full(5));
  const { steps } = record(part2, forest);
  const seen = new Set<string>();
  for (const step of steps) {
    for (const square of step.squares) {
      expect([square.row, square.col]).toEqual([step.row, step.col]);
      const key = corners(square).map(([r, c]) => `${r},${c}`).sort().join(" ");
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  }
  expect(steps.length).toBe(forest.trees.length);
});

test("sorts squares by the length of their side", () => {
  expect(sizeOf(0, 3)).toBe(0);
  expect(sizeOf(1, 3)).toBe(1);
  expect(sizeOf(0, 9)).toBe(1);
  expect(sizeOf(20, 20)).toBe(3);
});

test("solves its generated sample", () => {
  expect(solve(part1, parse(day03.sample()))).toBe(9);
  expect(solve(part2, parse(day03.sample()))).toBe(29);
});

test("reports the squares by size and rewinds", () => {
  const { steps } = record(part1, parse(full(3)));
  const report = day03.reporter(steps, 0);
  expect(report(1).detail).toBe("2 squares start here, 2 in total");
  expect(report(steps.length).rows.map((row) => row.value)).toEqual([5, 0, 0, 0]);
  expect(report(steps.length).phase).toBe("Every tree checked");
  expect(report(0).detail).toBe("No square found yet");
});
