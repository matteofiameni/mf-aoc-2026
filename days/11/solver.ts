import type { Answer, Solver } from "../../engine/types.ts";

/** The item number of the hard copy of pi: where part 1 starts and what part 2 must reach. */
export const ITEM = 2026n;

/** `acc = acc + x` adds; `acc = x - acc` reflects. A condition, if any, tests the accumulator first. */
export interface Instruction {
  kind: "add" | "reflect";
  x: bigint;
  test?: { op: "<" | ">"; y: bigint };
}

export interface Input {
  program: Instruction[];
}

/** Inclusive range of integers. */
export type Range = [bigint, bigint];

export type Step =
  /** Part 1: one instruction, run or skipped. */
  | { kind: "run"; line: number; instruction: Instruction; before: bigint; after: bigint; taken: boolean }
  /**
   * Part 2: the locations that reach the item, as they stand before `line`, which is the program
   * length for the item itself. The counts are exact; `cover` is the share of each of the `BINS`
   * slices of the drawing scale, from -`extent` to `extent`, that the ranges fill.
   */
  | { kind: "back"; line: number; instruction?: Instruction; ranges: number; count: bigint; low: bigint; high: bigint; extent: number; cover: Float32Array };

const LINE = /^acc = (?:acc \+ (-?\d+)|(-?\d+) - acc)(?: if acc ([<>]) (-?\d+))?$/;

export function parse(raw: string): Input {
  const lines = raw.split("\n").filter((line) => line.trim() !== "");
  if (lines.length === 0) throw new Error("there are no instructions");
  const program = lines.map((line, i): Instruction => {
    const match = LINE.exec(line.trim());
    if (!match) throw new Error(`line ${i + 1}: "${line.trim()}" is not an instruction`);
    const [, add, reflect, op, y] = match;
    return {
      kind: add !== undefined ? "add" : "reflect",
      x: BigInt(add ?? reflect!),
      ...(op ? { test: { op: op as "<" | ">", y: BigInt(y!) } } : {}),
    };
  });
  return { program };
}

/** The instruction as the input writes it. */
export const text = ({ kind, x, test }: Instruction) =>
  `${kind === "add" ? `acc = acc + ${x}` : `acc = ${x} - acc`}${test ? ` if acc ${test.op} ${test.y}` : ""}`;

/** Whether the instruction applies to the accumulator. */
export const applies = ({ test }: Instruction, acc: bigint) => !test || (test.op === "<" ? acc < test.y : acc > test.y);

export const apply = (instruction: Instruction, acc: bigint) =>
  !applies(instruction, acc) ? acc : instruction.kind === "add" ? acc + instruction.x : instruction.x - acc;

/** Signed logarithmic scale, so that 2026 and a hundred trillion share a shelf. */
export const scale = (value: bigint | number) => {
  const n = Number(value);
  return Math.sign(n) * Math.log10(1 + Math.abs(n));
};

const answer = (value: bigint): Answer => (value >= -BigInt(Number.MAX_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : String(value));

export const part1: Solver<Input, Step> = function* ({ program }) {
  let acc = ITEM;
  for (const [line, instruction] of program.entries()) {
    const taken = applies(instruction, acc);
    const after = apply(instruction, acc);
    yield { kind: "run", line, instruction, before: acc, after, taken };
    acc = after;
  }
  return answer(acc);
};

const min = (a: bigint, b: bigint) => (a < b ? a : b);
const max = (a: bigint, b: bigint) => (a > b ? a : b);

/** Sorts the ranges and joins those that overlap or touch. */
export function merge(ranges: Range[]): Range[] {
  const sorted = ranges.filter(([a, b]) => a <= b).sort((p, q) => (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0));
  const out: Range[] = [];
  for (const [a, b] of sorted) {
    const last = out.at(-1);
    if (last && a <= last[1] + 1n) last[1] = max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/**
 * The values before an instruction that leave it inside `after`. Every branch of an instruction
 * is a bijection, so its preimage is a shift or a mirror of each range: the instruction's own
 * preimage where its condition holds, and the range itself where it does not.
 */
export function unrun(instruction: Instruction, after: Range[]): Range[] {
  const { kind, x, test } = instruction;
  const moved = after.map(([a, b]): Range => (kind === "add" ? [a - x, b - x] : [x - b, x - a]));
  if (!test) return merge(moved);
  const out: Range[] = [];
  for (const [a, b] of moved) out.push(test.op === "<" ? [a, min(b, test.y - 1n)] : [max(a, test.y + 1n), b]);
  for (const [a, b] of after) out.push(test.op === "<" ? [max(a, test.y), b] : [a, min(b, test.y)]);
  return merge(out);
}

/** Slices of the drawing scale that part 2 reports. */
export const BINS = 240;

/** Value at a point of the drawing scale, the inverse of `scale`. */
const unscale = (s: number) => Math.sign(s) * (10 ** Math.abs(s) - 1);

/** Half the drawing scale: past every constant of the program and the item. */
export function extent(program: Instruction[]) {
  let most = scale(ITEM);
  for (const { x, test } of program) most = Math.max(most, Math.abs(scale(x)), test ? Math.abs(scale(test.y)) : 0);
  return Math.ceil(most + 0.5);
}

/** Share of each slice of the scale that the ranges fill, where a slice runs from one edge to the next. */
function cover(ranges: Range[], extent: number): Float32Array {
  const edges = Array.from({ length: BINS + 1 }, (_, k) => unscale(-extent + (2 * extent * k) / BINS));
  const sums = new Float64Array(BINS);
  const slice = (v: number) => Math.min(BINS - 1, Math.max(0, Math.floor(((scale(v) + extent) / (2 * extent)) * BINS)));
  for (const range of ranges) {
    const [a, b] = [Number(range[0]), Number(range[1])];
    for (let k = slice(a), last = slice(b); k <= last; k++) sums[k]! += Math.max(0, Math.min(b + 0.5, edges[k + 1]!) - Math.max(a - 0.5, edges[k]!));
  }
  return Float32Array.from(sums, (sum, k) => Math.min(1, sum / (edges[k + 1]! - edges[k]!)));
}

function summary(line: number, ranges: Range[], width: number, instruction?: Instruction): Step {
  let count = 0n;
  for (const [a, b] of ranges) count += b - a + 1n;
  return {
    kind: "back",
    line,
    ...(instruction ? { instruction } : {}),
    ranges: ranges.length,
    count,
    low: ranges[0]?.[0] ?? 0n,
    high: ranges.at(-1)?.[1] ?? 0n,
    extent: width,
    cover: cover(ranges, width),
  };
}

/**
 * Walks the program backwards from the item, keeping every location that still reaches it as
 * a union of ranges. Each instruction is a bijection on either side of its condition, so a
 * single value has finitely many preimages and every range stays bounded.
 */
export const part2: Solver<Input, Step> = function* ({ program }) {
  const width = extent(program);
  let ranges: Range[] = [[ITEM, ITEM]];
  yield summary(program.length, ranges, width);
  for (let line = program.length - 1; line >= 0; line--) {
    ranges = unrun(program[line]!, ranges);
    yield summary(line, ranges, width, program[line]);
  }
  let count = 0n;
  for (const [a, b] of ranges) count += b - a + 1n;
  return answer(count);
};
