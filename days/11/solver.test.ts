import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { ITEM, apply, merge, parse, part1, part2, text, unrun } from "./solver.ts";

// The example of the puzzle.
const example = [
  "acc = acc + 48 if acc < 460",
  "acc = 1538 - acc",
  "acc = 2109 - acc if acc > 1055",
  "acc = acc + 513",
  "acc = acc + -8 if acc > 1554",
  "acc = 3937 - acc",
  "acc = 4773 - acc if acc > 2385",
  "acc = acc + 1 if acc > 2380",
  "acc = 4765 - acc if acc < 2382",
  "acc = acc + -1 if acc < 2384",
  "acc = 4769 - acc if acc < 2385",
  "acc = acc + -359",
].join("\n");

test("reads the instructions and rejects what is not one", () => {
  const { program } = parse(`${example}\n`);
  expect(program.length).toBe(12);
  expect(program.map(text).join("\n")).toBe(example);
  expect(() => parse("\n")).toThrow("there are no instructions");
  expect(() => parse("acc = acc * 2")).toThrow('line 1: "acc = acc * 2" is not an instruction');
});

test("runs the example as the puzzle does", () => {
  const { steps, answer } = record(part1, parse(example));
  expect(answer).toBe(3545);
  expect(steps.length).toBe(12);
  // The puzzle's own conditions: the first line does nothing to 2026, the second always runs.
  expect(steps.slice(0, 2).map((step: any) => step.taken)).toEqual([false, true]);
  expect((steps[0] as any).before).toBe(ITEM);
});

test("conditions compare strictly", () => {
  expect(solve(part1, parse("acc = acc + 10 if acc < 2026"))).toBe(2026);
  expect(solve(part1, parse("acc = acc + 10 if acc < 2027\nacc = acc + 10 if acc < 2036"))).toBe(2036);
  expect(solve(part1, parse("acc = 4000 - acc if acc > 2025"))).toBe(1974);
});

test("keeps every digit past the safe integers", () => {
  expect(solve(part1, parse("acc = acc + 9007199254740993\nacc = acc + 9007199254740993"))).toBe("18014398509484012");
});

// The 40 locations the puzzle lists for its example.
const reaching = [
  412, 415, 416, 421, 422, 423, 424, 429, 430, 433, 438, 441, 442, 447, 448, 449, 450, 455, 456, 459, 460, 463, 464, 469, 470, 471, 472, 477, 478, 481, 486, 489,
  490, 495, 496, 497, 498, 503, 504, 507,
].map(BigInt);

test("finds the locations of the example as the puzzle lists them", () => {
  const { program } = parse(example);
  const { steps, answer } = record(part2, { program });
  expect(answer).toBe(40);
  const last = steps.at(-1) as any;
  expect([last.low, last.high, last.ranges]).toEqual([412n, 507n, 19]);
  // Each listed location runs to the item, and no other one between them does.
  for (let location = 400n; location <= 520n; location++) {
    const end = program.reduce((acc, instruction) => apply(instruction, acc), location);
    expect(end === ITEM).toBe(reaching.includes(location));
  }
});

test("maps ranges back through each kind of instruction", () => {
  expect(merge([[5n, 7n], [1n, 2n], [3n, 3n], [10n, 9n]])).toEqual([[1n, 3n], [5n, 7n]]);
  const [shift, mirror, gated] = parse("acc = acc + 10\nacc = 100 - acc\nacc = acc + 10 if acc < 20").program;
  expect(unrun(shift!, [[20n, 30n]])).toEqual([[10n, 20n]]);
  expect(unrun(mirror!, [[20n, 30n]])).toEqual([[70n, 80n]]);
  // Below 20 the line shifts by 10, so 20 and 21 have no value before them; from 20 up it keeps the value.
  expect(unrun(gated!, [[22n, 30n]])).toEqual([[12n, 19n], [22n, 30n]]);
  expect(unrun(gated!, [[18n, 24n]])).toEqual([[8n, 14n], [20n, 24n]]);
});

test("generates a program shaped like a real input", () => {
  const input = parse(sample());
  expect(input.program.length).toBeGreaterThan(80);
  // The item swings across zero far from where it started, and its locations break into thousands of ranges.
  expect(BigInt(solve(part1, input)) === ITEM).toBe(false);
  const { steps, answer } = record(part2, input);
  expect(Math.max(...steps.map((step: any) => step.ranges))).toBeGreaterThan(1000);
  expect(BigInt(answer)).toBeGreaterThan(10n ** 12n);
});

test("reports the accumulator line by line", () => {
  const { steps } = record(part1, parse(example));
  const report = reporter(steps, 0);
  expect(report(0).progress).toEqual({ label: "Lines", value: "0 / 12" });
  expect(report(0).rows[0]!.value).toBe("2,026");
  expect(report(1).detail).toBe("Skipped: 2,026 is not below 460");
  expect(report(2).detail).toBe("2,026 becomes -488");
  const end = report(steps.length);
  expect(end.phase).toBe("Location 3,545");
  expect(end.rows[0]!.value).toBe("3,545");
});

test("reports the locations from the last line up", () => {
  const { steps } = record(part2, parse(example));
  const report = reporter(steps, 1);
  expect(report(1).progress).toEqual({ label: "Lines undone", value: "0 / 12" });
  expect(report(1).rows[0]!.value).toBe("1");
  const end = report(steps.length);
  expect(end.progress.value).toBe("12 / 12");
  expect(end.phase).toBe("40 locations produce item 2,026");
  expect(end.rows[1]!.value).toBe("19");
});
