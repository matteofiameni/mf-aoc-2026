import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { day06 } from "./index.ts";
import { apply, orient, parse, part1, part2, type Input } from "./solver.ts";

// The example of the puzzle, a grid of 3 by 3:
// 4--9--2
// 1--6--5
// 3--8--7
const example = parse("7-8\n6-9,8\n1-4,6\n5-7,6,2\n9-2,4\n3-1\n8-3");
const exampleAnchors = [
  { light: 1, x: 11, y: 20 },
  { light: 2, x: 10, y: 22 },
  { light: 3, x: 12, y: 20 },
];

/** A grid of side n written row by row, IDs from 1, each wire once. */
function grid(side: number): string {
  const lines: string[] = [];
  for (let cell = 0; cell < side * side; cell++) {
    const wired = [];
    if (cell % side < side - 1) wired.push(cell + 2);
    if (cell + side < side * side) wired.push(cell + side + 1);
    if (wired.length > 0) lines.push(`${cell + 1}-${wired.join(",")}`);
  }
  return lines.join("\n");
}

test("reads wires in both directions", () => {
  expect(example.get(7)).toEqual([8, 5]);
  expect(example.get(5)).toEqual([7, 6, 2]);
  expect(example.size).toBe(9);
});

test("rejects lines that are not lights and wires", () => {
  expect(() => parse("1-2\n3:4")).toThrow('line 2: "3:4" is not a light and its wires');
  expect(() => parse("1-1")).toThrow("line 1: light 1 is wired to itself");
  expect(() => parse(" \n")).toThrow("no lights");
});

test("rejects shapes that are not a square grid", () => {
  expect(() => solve(part1, parse("1-2\n2-3"))).toThrow("3 lights do not make a square grid");
  expect(() => solve(part1, parse("1-2\n2-3\n3-4"))).toThrow("3 wires do not fit a grid of side 2");
  expect(() => solve(part1, parse("1-2\n2-3\n3-4\n4-1\n1-3"))).toThrow("5 wires do not fit a grid of side 2");
  expect(() => solve(part1, parse(grid(4)))).toThrow("a grid of side 4 has no middle light");
});

test("finds the middle light of the example", () => {
  expect(solve(part1, example)).toBe(6);
});

test("runs one wave from each corner, one front per distance", () => {
  const { steps } = record(part1, example);
  expect(steps.map((step) => (step.type === "reach" ? step.corner : -1))).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3]);
  expect(steps[0]).toMatchObject({ corners: [2, 3, 4, 7], distance: 0, lights: [2] });
  expect(steps[1]).toMatchObject({ distance: 1, lights: [5, 9] });
  expect(steps[2]).toMatchObject({ distance: 2, lights: [7, 6, 4] });
});

test("turns each symmetry of the square", () => {
  const seen = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((symmetry) => apply(symmetry, [1, 2]).join(",")));
  expect(seen.size).toBe(8);
  expect(apply(1, [1, 2])).toEqual([-2, 1]);
  expect(apply(4, [1, 2])).toEqual([1, -2]);
});

test("places the example on its anchors", () => {
  expect(solve(() => orient(example, exampleAnchors, 7), example)).toBe("12,22");
  expect(solve(() => orient(example, exampleAnchors, 6), example)).toBe("11,21");
});

test("finds every orientation of a generated grid", () => {
  const wires: Input = parse(grid(5));
  // Light 1 is at row 0, column 0 of the grid as written; 2 at column 1; 6 at row 1.
  for (let symmetry = 0; symmetry < 8; symmetry++) {
    const land = (row: number, column: number) => {
      const [x, y] = apply(symmetry, [row, column]);
      return { x: x + 100, y: y + 100 };
    };
    const anchors = [
      { light: 1, ...land(0, 0) },
      { light: 2, ...land(0, 1) },
      { light: 6, ...land(1, 0) },
    ];
    const target = land(4, 4);
    expect(solve(() => orient(wires, anchors, 25), wires)).toBe(`${target.x},${target.y}`);
  }
});

test("rejects anchors no orientation fits", () => {
  const anchors = [...exampleAnchors.slice(0, 2), { light: 3, x: 40, y: 40 }];
  expect(() => solve(() => orient(example, anchors, 7), example)).toThrow("no orientation puts every anchored light on its anchor");
  expect(() => solve(part2, example)).toThrow("there is no light 2026");
});

test("solves its generated sample", () => {
  expect(solve(part1, parse(day06.sample()))).toBe(333);
  expect(solve(part2, parse(day06.sample()))).toBe("38,22");
});

test("reports the waves and the middle light", () => {
  const { steps } = record(part1, example);
  const report = day06.reporter(steps, 0);
  expect(report(0).detail).toBe("The corners are the lights with two wires: 2, 3, 4, 7");
  expect(report(3).detail).toBe("3 lights are 2 wires from corner 2, light 7 among them");
  expect(report(steps.length).rows.map((row) => row.value)).toEqual(["9 / 9", "9 / 9", "9 / 9", "9 / 9"]);
  expect(report(steps.length).phase).toBe("Light 6 is 2 wires from every corner");
  expect(report(1).rows[0]!.value).toBe("1 / 9");
});

test("reports the orientations tried in part 2", () => {
  const { steps } = record(part2, parse(day06.sample()));
  const report = day06.reporter(steps, 1);
  const end = report(steps.length);
  expect(end.rows.slice(0, 2).map((row) => row.value)).toEqual(["1681 / 1681", "1681 / 1681"]);
  expect(end.rows.at(-1)!.value).toBe("3 / 3 anchors");
  expect(end.phase).toBe("Every anchor fits: light 2026 is at 38,22");
});
