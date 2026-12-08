import type { Answer, Solver } from "../../engine/types.ts";

/** Part 2 adds this to the password start, as the puzzle says. */
export const SHIFT = 100_000_000_000_000;

/** Seed letters, and the password as a 1-based start and a length. */
export type Input = { seed: string; start: number; length: number };

/**
 * Part 1 yields one `extend` per step of the algorithm: step `n` copies, reversed, the
 * `letters` that start at 0-based index `from`, and the string is then `size` letters long.
 * A final `read` takes the password out of the string.
 *
 * Part 2 yields one `hop` per block crossed while tracing a letter of the password back to
 * the seed: the letter at 0-based `position` sits in the block of step `block` and copies the
 * letter at `source`. When `source` falls in the seed, `letter` is set.
 *
 * Every step carries the seed, which the report and the scene start from.
 */
export type Step = { seed: string } & (
  | { kind: "extend"; n: number; from: number; letters: string; size: number; needed: number }
  | { kind: "read"; from: number; password: string }
  | { kind: "hop"; index: number; position: number; block: number; source: number; letter?: string }
);

const SEED = /^Seed:\s*([a-z]+)$/;
const START = /^Password start:\s*(\d+)$/;
const LENGTH = /^Password length:\s*(\d+)$/;

export function parse(raw: string): Input {
  const lines = raw
    .split("\n")
    .map((text) => text.trim())
    .filter((text) => text.length > 0);
  const read = (pattern: RegExp, label: string) => {
    const match = lines.map((line) => pattern.exec(line)).find((found) => found !== null);
    if (!match) throw new Error(`missing "${label}"`);
    return match[1]!;
  };
  for (const line of lines) {
    if (![SEED, START, LENGTH].some((pattern) => pattern.test(line))) throw new Error(`"${line}" is not a seed or a password parameter`);
  }
  const seed = read(SEED, "Seed: <letters>");
  const start = Number(read(START, "Password start: <number>"));
  const length = Number(read(LENGTH, "Password length: <number>"));
  // Step 2 copies letters 2 and 3, so a seed of one letter would read past the end of the string.
  if (seed.length < 2) throw new Error("the seed needs at least 2 letters");
  if (start < 1) throw new Error("the password starts at letter 1 or later");
  if (length < 1) throw new Error("the password needs at least 1 letter");
  if (start + length + SHIFT > Number.MAX_SAFE_INTEGER) throw new Error("the password lies beyond exact positions");
  return { seed, start, length };
}

const reverse = (text: string) => [...text].reverse().join("");

/** Builds the string step by step until it holds the password, then reads it. */
export const part1: Solver<Input, Step> = function* ({ seed, start, length }): Generator<Step, Answer, void> {
  const needed = start - 1 + length;
  let text = seed;
  for (let n = 1; text.length < needed; n++) {
    const letters = reverse(text.slice(n - 1, 2 * n - 1));
    text += letters;
    yield { seed, kind: "extend", n, from: n - 1, letters, size: text.length, needed };
  }
  const password = text.slice(start - 1, needed);
  yield { seed, kind: "read", from: start - 1, password };
  return password;
};

/** Length of the string after step `n`. */
export const sizeAfter = (seed: number, n: number) => seed + (n * (n + 1)) / 2;

/** The step whose block holds the 0-based `position`, which must lie past the seed. */
export function blockOf(seed: number, position: number): number {
  // Solves seed + n(n + 1)/2 > position, then corrects the rounding of the square root.
  let n = Math.ceil((Math.sqrt(1 + 8 * (position - seed + 1)) - 1) / 2);
  while (n > 1 && sizeAfter(seed, n - 1) > position) n--;
  while (sizeAfter(seed, n) <= position) n++;
  return n;
}

/**
 * Step n appends, reversed, the letters from index n - 1 to 2n - 2. The k-th letter of its
 * block is therefore the letter at 2n - 2 - k, which lies earlier in the string; repeating
 * this reaches the seed without building the string.
 */
export function* trace(seed: string, position: number, index: number): Generator<Step, string, void> {
  for (;;) {
    const block = blockOf(seed.length, position);
    const source = 2 * block - 2 - (position - sizeAfter(seed.length, block - 1));
    const letter = source < seed.length ? seed[source] : undefined;
    yield { seed, kind: "hop", index, position, block, source, ...(letter === undefined ? {} : { letter }) };
    if (letter !== undefined) return letter;
    position = source;
  }
}

/** Reads `length` letters from the 0-based `from`, each traced back to the seed. */
export function* password(seed: string, from: number, length: number): Generator<Step, string, void> {
  let text = "";
  for (let index = 0; index < length; index++) {
    const position = from + index;
    text += position < seed.length ? seed[position] : yield* trace(seed, position, index);
  }
  return text;
}

/** The start moves past a hundred trillion letters, so every letter is traced back instead. */
export const part2: Solver<Input, Step> = function* ({ seed, start, length }): Generator<Step, Answer, void> {
  return yield* password(seed, start - 1 + SHIFT, length);
};
