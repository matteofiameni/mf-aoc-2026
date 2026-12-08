import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { day08 } from "./index.ts";
import { reporter } from "./report.ts";
import { blockOf, parse, part1, part2, password, sizeAfter } from "./solver.ts";

// The example of the puzzle.
const example = parse(["Seed: abcde", "Password start: 60", "Password length: 8"].join("\n"));

/** The string after `steps` steps, built the slow way. */
function build(seed: string, steps: number): string {
  let text = seed;
  for (let n = 1; n <= steps; n++) text += [...text.slice(n - 1, 2 * n - 1)].reverse().join("");
  return text;
}

test("reads the seed and the password parameters", () => {
  expect(example).toEqual({ seed: "abcde", start: 60, length: 8 });
  expect(parse("Password length: 2\n\nSeed: xy\nPassword start: 1\n")).toEqual({ seed: "xy", start: 1, length: 2 });
});

test("rejects inputs that are not a seed and its parameters", () => {
  expect(() => parse("Seed: abc\nPassword start: 1")).toThrow('missing "Password length: <number>"');
  expect(() => parse("Seed: abc\nPassword start: 1\nPassword length: 2\nSalt: x")).toThrow('"Salt: x" is not a seed or a password parameter');
  expect(() => parse("Seed: a\nPassword start: 1\nPassword length: 2")).toThrow("the seed needs at least 2 letters");
  expect(() => parse("Seed: ab\nPassword start: 0\nPassword length: 2")).toThrow("the password starts at letter 1 or later");
  expect(() => parse("Seed: ab\nPassword start: 9007199254740000\nPassword length: 2")).toThrow("beyond exact positions");
});

test("extends the seed of the example as the puzzle shows", () => {
  const { steps, answer } = record(part1, example);
  expect(answer).toBe("dceacbed");
  const grown = steps.filter((step) => step.kind === "extend");
  expect(grown.map((step) => step.letters).slice(0, 4)).toEqual(["a", "cb", "edc", "caed"]);
  expect(grown.at(-1)).toMatchObject({ n: 11, size: 71, needed: 67 });
  expect(steps.at(-1)).toMatchObject({ kind: "read", from: 59, password: "dceacbed" });
});

test("finds the step whose block holds a position", () => {
  expect(sizeAfter(5, 0)).toBe(5);
  expect(sizeAfter(5, 11)).toBe(71);
  // Block of step n covers the positions from sizeAfter(n − 1) to sizeAfter(n) − 1.
  for (let position = 5; position < 2000; position++) {
    const n = blockOf(5, position);
    expect(sizeAfter(5, n - 1)).toBeLessThanOrEqual(position);
    expect(sizeAfter(5, n)).toBeGreaterThan(position);
  }
  expect(blockOf(5, 100_000_000_000_059)).toBe(14_142_136);
});

test("traces every letter back to the letter the string holds", () => {
  for (const seed of ["ab", "abcde", "qwertyui"]) {
    const text = build(seed, 60);
    expect(solve(() => password(seed, 0, text.length), example)).toBe(text);
  }
});

test("reads the password of part 2 of the example", () => {
  const { steps, answer } = record(part2, example);
  expect(answer).toBe("edebcaac");
  const first = steps.filter((step) => step.kind === "hop" && step.index === 0);
  expect(first[0]).toMatchObject({ position: 100_000_000_000_059, block: 14_142_136 });
  const last = first.at(-1)!;
  expect(last).toMatchObject({ letter: "e" });
  expect(last.kind === "hop" ? last.source : -1).toBeGreaterThanOrEqual(0);
  expect(last.kind === "hop" ? last.source : 5).toBeLessThan(5);
});

test("reports the letters by letter of the seed", () => {
  const { steps } = record(part1, example);
  const report = reporter(steps, 0);
  expect(report(0).rows.map(({ value }) => value)).toEqual([1, 1, 1, 1, 1]);
  expect(report(steps.length).phase).toBe("The password is dceacbed");
  expect(report(steps.length).rows.reduce((sum, { value }) => sum + Number(value), 0)).toBe(71);

  const traced = record(part2, example).steps;
  const second = reporter(traced, 1);
  expect(second(traced.length).rows.at(-1)).toEqual({ label: "Password so far", value: "edebcaac" });
  expect(second(traced.length).progress.value).toBe("8 / 8");
});

test("generates a sample at the scale of a real input", () => {
  const input = parse(day08.sample());
  expect(new Set(input.seed).size).toBe(8);
  expect(input.length).toBe(16);
  expect(input.start).toBeGreaterThanOrEqual(1000);
});
