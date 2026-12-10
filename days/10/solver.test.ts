import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { createFloor } from "./floor.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { DIRECTIONS, broadcasts, parse, part1, part2 } from "./solver.ts";

// The example of the puzzle: three regions.
const first = [
  "###################",
  "#@#...#@....#@....#",
  "#.#.#.#.###.#.#####",
  "#...#.#.#.#.#.#...#",
  "#.#####.#.#.#.#.#.#",
  "#....S#...#S#...#S#",
  "###################",
];
const second = [
  "#########################",
  "#@..#.#@....#@..#.#@....#",
  "#.###.#.#####.#.#.#####.#",
  "#.....#.#...#.#.#.#.#...#",
  "#####.#.#.###.###.#.#.###",
  "#....S#....S#....S#....S#",
  "#########################",
];
const third = [
  "#########################",
  "#@..#...#@....#.#@......#",
  "#.#.#.#.#.#####.#.#.#####",
  "#.#...#.#.#.....#.#.....#",
  "#.#######.#.###.#.#####.#",
  "#...#...#.#...#.#.#...#.#",
  "#.#.#.###.###.#.#.###.#.#",
  "#.#....S#.....#S#...#..S#",
  "#########################",
];
const example = [first, second, third].map((rows) => rows.join("\n")).join("\n\n");

/** Instructions of a run, per region, as letters. */
const letters = (steps: ReturnType<typeof record>["steps"], region: number) =>
  steps.flatMap((step: any) => (step.region === region && (step.kind === "move" || step.kind === "broadcast") ? [DIRECTIONS[step.dir]] : [])).join("");

test("reads the regions and rejects what is not one", () => {
  const { regions } = parse(`${example}\n`);
  expect(regions.map((region) => region.robots.length)).toEqual([3, 4, 3]);
  expect(regions[0]!.robots).toEqual([20, 26, 32]);
  expect(() => parse("\n\n")).toThrow("there are no regions");
  expect(() => parse("###\n#.#\n###")).toThrow("region 1 has no robots");
  expect(() => parse("####\n#@S\n####")).toThrow("region 1: row 2 has 3 tiles, not 4");
  expect(() => parse("###\n#@x\n###")).toThrow('region 1: "x" in row 2 is not a tile');
  expect(() => parse("#####\n#@.@#\n#..S#\n#####")).toThrow("region 1: the robots at row 2, column 2 and row 2, column 4 share an area");
  expect(() => parse("###\n#@#\n###\n\n####\n#@S#\n####")).toThrow("region 1: the robot at row 2, column 2 cannot reach a shelter");
});

test("moves one robot at a time as the puzzle counts", () => {
  const { steps, answer } = record(part1, parse(example));
  expect(answer).toBe(48384);
  expect([0, 1, 2].map((region) => letters(steps, region).length)).toEqual([28, 36, 48]);
  // Every robot ends on a shelter.
  const floor = createFloor(steps);
  floor.seek(steps.length);
  floor.regions.forEach((region, i) => expect(floor.sheltered(i)).toBe(region.starts.length));
});

test("broadcasts to every robot as the puzzle counts", () => {
  const { steps, answer } = record(part2, parse(example));
  expect(answer).toBe(11424);
  expect([0, 1, 2].map((region) => letters(steps, region).length)).toEqual([21, 16, 34]);
  // The puzzle's own plan for the first region shelters everyone too.
  const floor = createFloor([steps[0]!, ...[..."RRRRDLLLLDDDDRRUURRDD"].map((l) => ({ kind: "broadcast" as const, region: 0, dir: DIRECTIONS.indexOf(l) }))]);
  floor.seek(22);
  expect(floor.sheltered(0)).toBe(3);
});

test("the estimate never exceeds the plan it finds", () => {
  for (const region of parse(example).regions) {
    const { path, bound } = broadcasts(region);
    expect(bound).toBeLessThanOrEqual(path.length);
  }
  // A single robot needs its own shortest path.
  expect(broadcasts(parse("######\n#@..S#\n######").regions[0]!).path).toEqual([3, 3, 3]);
});

test("finds no plan where two robots cannot both be sheltered", () => {
  // Left and right move the robots the same way; the shelters are on opposite sides.
  const apart = ["#####", "#S.@#", "#####", "#####", "#@.S#", "#####"].join("\n");
  expect(solve(part1, parse(apart))).toBe(4);
  expect(() => solve(part2, parse(apart))).toThrow("region 1: the robots can never all be in shelters at once");
});

test("generates regions that every part can solve", () => {
  const input = parse(sample());
  expect(input.regions.length).toBe(5);
  expect(solve(part1, input)).toBeGreaterThan(0);
  expect(solve(part2, input)).toBeGreaterThan(0);
});

test("reports instructions by region and the product", () => {
  const { steps, answer } = record(part2, parse(example));
  const report = reporter(steps, 1);
  expect(report(0).progress).toEqual({ label: "Broadcasts", value: "0 / 71" });
  const end = report(steps.length);
  expect(end.progress.value).toBe("71 / 71");
  expect(end.rows.find((row) => row.label === "Product so far")!.value).toBe(Number(answer).toLocaleString("en-US"));
  expect(end.rows.find((row) => row.label === "Sheltered robots")!.value).toBe("10 / 10");
  // Seeking back replays from the start.
  expect(report(0).progress.value).toBe("0 / 71");
});
