import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { day05 } from "./index.ts";
import { LIMIT, parse, part1, part2, press } from "./solver.ts";

// Made-up buttons, one of each kind.
const buttons = parse("[9] [*9] [/2] [1->9] [oct] [bksp]");
const [append, times, half, swap, oct, bksp] = buttons.buttons;

test("reads every kind of button", () => {
  expect(parse("[12]\n[*3]  [/4] [0->7] [oct] [bksp]").buttons.map((button) => button.kind)).toEqual([
    "append", "multiply", "divide", "replace", "oct", "bksp",
  ]);
});

test("rejects unknown buttons and division by zero", () => {
  expect(() => parse("[3] [+2]")).toThrow('button 2: "[+2]" is not a button');
  expect(() => parse("[/0]")).toThrow('button 1: "[/0]" divides by zero');
  expect(() => parse("  \n")).toThrow("no buttons");
});

test("presses each kind of button", () => {
  expect(press(0n, append!)).toBe(9n);
  expect(press(9n, append!)).toBe(99n);
  expect(press(0n, times!)).toBe(0n);
  expect(press(118n, half!)).toBe(59n);
  expect(press(101n, swap!)).toBe(909n);
  expect(press(123n, oct!)).toBe(173n);
  expect(press(26n, bksp!)).toBe(2n);
  expect(press(2n, bksp!)).toBe(0n);
  expect(press(100n, parse("[1->0]").buttons[0]!)).toBe(0n);
});

test("reaches each number once, with the fewest presses", () => {
  const { steps, answer } = record(part1, buttons);
  expect(new Set(steps.map((step) => step.value)).size).toBe(steps.length);
  expect(steps.map((step) => step.presses)).toEqual([...steps.map((step) => step.presses)].sort((a, b) => a - b));
  expect(steps.find((step) => step.value === 99n)).toMatchObject({ from: 9n, button: 0, presses: 2 });
  expect(steps.at(-1)!.total).toBe(BigInt(answer));
});

test("stops after three presses in part 1", () => {
  expect(solve(part1, parse("[1]"))).toBe(1 + 11 + 111);
  expect(Math.max(...record(part1, buttons).steps.map((step) => step.presses))).toBe(3);
});

test("keeps the screen within four digits in part 2", () => {
  expect(solve(part2, parse("[1]"))).toBe(1 + 11 + 111 + 1111);
  expect(record(part2, buttons).steps.every((step) => step.value <= LIMIT)).toBe(true);
});

test("returns a sum past the safe integers as text", () => {
  expect(solve(part1, parse("[999999999]"))).toBe(String(999999999n + 999999999999999999n + 999999999999999999999999999n));
});

test("solves its generated sample", () => {
  expect(solve(part1, parse(day05.sample()))).toBe(9159);
  expect(solve(part2, parse(day05.sample()))).toBe(31941511);
});

test("reports the new numbers by button and rewinds", () => {
  const { steps } = record(part1, parse("[1] [*2]"));
  const report = day05.reporter(steps, 0);
  expect(steps.map((step) => step.value)).toEqual([1n, 11n, 2n, 111n, 22n, 21n, 4n]);
  expect(report(steps.length).rows.map((row) => row.value)).toEqual([4, 3]);
  expect(report(2).detail).toBe("1 becomes 11 with [1]; the sum is 12");
  expect(report(0).detail).toBe("0 counts as reached, with no button pressed");
});

test("reports the numbers by presses in part 2", () => {
  const { steps } = record(part2, parse("[1]"));
  const report = day05.reporter(steps, 1);
  expect(report(steps.length).rows.slice(0, 5).map((row) => row.value)).toEqual([1, 1, 1, 1, 0]);
  expect(report(steps.length).phase).toBe("Every reachable number found, within four digits");
});
