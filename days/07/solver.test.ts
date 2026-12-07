import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { day07 } from "./index.ts";
import { describe } from "./report.ts";
import { follow, parse, part1, part2, solve as solveFor } from "./solver.ts";

// The example of the puzzle; G leads to H, which nothing describes.
const example = parse(
  [
    "A is at 10606,13707",
    "B is +17,-161 from A",
    "C is -91,+60 from D",
    "E is at 10379,13888",
    "G is +0,-0 from H",
    "SHOVEL is between F and C",
    "F is at 9960,13817",
    "D is between E and B",
  ].join("\n"),
);

test("reads the three kinds of instruction", () => {
  expect(example[0]).toEqual({ kind: "at", name: "A", line: 1, at: [10606, 13707] });
  expect(example[1]).toEqual({ kind: "offset", name: "B", line: 2, from: "A", by: [17, -161] });
  expect(example[5]).toEqual({ kind: "between", name: "SHOVEL", line: 6, ends: ["F", "C"] });
  expect(example.map(describe)[1]).toBe("B is +17,-161 from A");
});

test("rejects lines that are not instructions", () => {
  expect(() => parse("A is at 1,2\nB is near A")).toThrow('line 2: "B is near A" is not a location instruction');
  expect(() => parse("A is +1,+2 from A")).toThrow("line 1: A is described by itself");
  expect(() => parse(" \n")).toThrow("no instructions");
});

test("locates the shovel of the example", () => {
  expect(solve(part1, example)).toBe("10185,13797");
});

test("places only what the shovel needs, in the order it becomes known", () => {
  const { steps } = record(part1, example);
  expect(steps.map(({ placed: [first] }) => `${first!.name}@${first!.at.join(",")}`)).toEqual([
    "A@10606,13707",
    "E@10379,13888",
    "F@9960,13817",
    "B@10623,13546",
    "D@10501,13717",
    "C@10410,13777",
    "SHOVEL@10185,13797",
  ]);
  expect(steps[0]).toMatchObject({ known: 1, total: 7, pipes: [] });
  expect(steps[4]!.pipes).toEqual([["E", "D"], ["B", "D"]]);
});

test("skips instructions that lead nowhere or round in a cycle", () => {
  const rules = parse(
    ["X is between GHOST and A", "X is between Y and A", "Y is +1,+1 from X", "X is +6,-6 from A", "A is at 0,0", "SHOVEL is between X and A"].join("\n"),
  );
  expect(solve(part1, rules)).toBe("3,-3");
});

test("accepts agreeing descriptions and rejects conflicting ones", () => {
  expect(solve(part1, parse("A is at 3,3\nA is +2,+2 from B\nB is at 1,1\nSHOVEL is between A and B"))).toBe("2,2");
  expect(() => solve(part1, parse("A is at 2,2\nB is at 0,0\nA is +4,+4 from B\nSHOVEL is +0,+0 from C\nC is between A and B"))).toThrow(
    "line 3: A is at 4,4, but also at 2,2",
  );
});

test("rejects a shovel that cannot be located", () => {
  expect(() => solve(part1, parse("A is at 1,1"))).toThrow("no instruction describes SHOVEL");
  expect(() => solve(part1, parse("SHOVEL is +1,+1 from A\nA is +1,+1 from SHOVEL"))).toThrow("the instructions never reach SHOVEL");
  expect(() => solve(part1, parse("A is at 0,0\nB is at 1,0\nSHOVEL is between A and B"))).toThrow(
    "SHOVEL is at 0.5,0, not on whole coordinates",
  );
});

test("follows to any target", () => {
  expect(solve(() => follow(example, "D"), example)).toBe("10501,13717");
});

// An X halfway to a ring of three locations nothing describes; the midpoints fix them all.
const ring = parse(
  [
    "X is between A and H",
    "P is at 4,0",
    "P is between H and J",
    "Q is at 6,4",
    "Q is between J and K",
    "R is at 2,4",
    "R is between K and H",
    "A is at 10,10",
    "X is +1,+1 from NOWHERE",
  ].join("\n"),
);

test("solves a ring that no single instruction places", () => {
  // H + J = (8, 0), J + K = (12, 8), K + H = (4, 8): H = (0, 0), J = (8, 0), K = (4, 8).
  const { steps, answer } = record(part2, ring);
  expect(answer).toBe("5,5");
  expect(() => solve(part1, ring)).toThrow("no instruction describes SHOVEL");
  expect(() => solve(() => follow(ring, "X"), ring)).toThrow("the instructions never reach X");
  const placed = steps.flatMap((step) => step.placed);
  expect(placed.filter(({ how }) => how === "at").map(({ name }) => name)).toEqual(["A", "P", "R", "Q"]);
  expect(placed.find(({ name }) => name === "H")).toEqual({ name: "H", at: [0, 0], how: "solved" });
  expect(placed.find(({ name }) => name === "X")).toEqual({ name: "X", at: [5, 5], how: "solved" });
  // The last instruction closes the ring and fixes the X, the ring and NOWHERE at once.
  expect(steps.at(-1)!.placed).toHaveLength(5);
  expect(steps.at(-1)!.solve).toEqual({ read: 9, rules: 9, rank: 9 });
});

test("works an instruction back when it leaves one unknown", () => {
  const rules = parse("Z is at 4,6\nA is at 2,2\nZ is between A and B\nC is +1,-1 from B\nX is +0,+0 from C");
  const placed = record(part2, rules).steps.flatMap((step) => step.placed);
  expect(placed.map(({ name, how }) => `${name}:${how}`)).toEqual(["Z:at", "A:at", "B:back", "C:offset", "X:offset"]);
  expect(placed[2]!.at).toEqual([6, 10]);
});

test("rejects a system that contradicts itself or leaves the X free", () => {
  expect(() => solve(part2, parse("A is at 1,1\nA is at 2,2\nX is between A and B"))).toThrow("line 2 contradicts the instructions before it");
  expect(() => solve(part2, parse("X is between A and B\nA is at 0,0"))).toThrow("the instructions do not fix X");
  expect(() => solve(part2, parse("A is at 0,0"))).toThrow("no instruction mentions X");
  expect(() => solve(() => solveFor(example, "SHOVEL"), example)).not.toThrow();
});

test("solves its generated sample", () => {
  const input = parse(day07.sample());
  expect(solve(part1, input)).toBe("13337,18813");
  expect(solve(part2, input)).toBe("12622,18928");
  expect(() => solve(() => follow(input, "X"), input)).toThrow("the instructions never reach X");
});

test("reports the instructions as they fire", () => {
  const { steps } = record(part1, example);
  const report = day07.reporter(steps, 0);
  expect(report(0).phase).toBe("7 locations could lead to the SHOVEL");
  expect(report(4).detail).toBe("Line 2: B is +17,-161 from A");
  expect(report(4).rows.map((row) => row.value)).toEqual([3, 1, 0]);
  expect(report(steps.length).phase).toBe("The SHOVEL is at 10185,13797");
  expect(report(steps.length).rows.map((row) => row.value)).toEqual([3, 2, 2]);
});

test("reports the locations solved together in part 2", () => {
  const { steps } = record(part2, ring);
  const report = day07.reporter(steps, 1);
  expect(report(0).phase).toBe("9 locations are connected to the X");
  const end = report(steps.length);
  expect(end.phase).toBe("The X is at 5,5");
  expect(end.rows.map((row) => row.value)).toEqual([4, 0, 0, 0, 5, "9 / 9"]);
  expect(end.progress.value).toBe("9 / 9");
});
