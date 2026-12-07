import type { Answer, Solver } from "../../engine/types.ts";

/** The locations the two parts ask for. */
export const SHOVEL = "SHOVEL";
export const BARREL = "X";

export type Point = [number, number];

/** One instruction: a location given outright, as an offset from another, or halfway between two others. */
export type Rule =
  | { kind: "at"; name: string; line: number; at: Point }
  | { kind: "offset"; name: string; line: number; from: string; by: Point }
  | { kind: "between"; name: string; line: number; ends: [string, string] };

/** The instructions in the order of the document. */
export type Input = Rule[];

/**
 * How a location got its place: by the one instruction that describes it, of that kind; by
 * working `back` through an instruction that needs it; or `solved` from several at once.
 */
export type How = Rule["kind"] | "back" | "solved";
export type Placement = { name: string; at: Point; how: How };

/**
 * One instruction used. `placed` lists the locations it fixes; `pipes` joins,
 * from source to location, the instructions whose locations are now all known. `known` of
 * `total` locations are placed after this step; part 2 also counts the instructions `read` of
 * `rules` and the `rank`, the independent ones among them.
 */
export type Step = {
  rule: Rule;
  placed: Placement[];
  pipes: [string, string][];
  known: number;
  total: number;
  solve?: { read: number; rules: number; rank: number };
};

const NAME = "[A-Z]+";
const AT = new RegExp(`^(${NAME}) is at (-?\\d+),(-?\\d+)$`);
const OFFSET = new RegExp(`^(${NAME}) is ([+-]\\d+),([+-]\\d+) from (${NAME})$`);
const BETWEEN = new RegExp(`^(${NAME}) is between (${NAME}) and (${NAME})$`);

/** One instruction per line. A location may be described more than once. */
export function parse(raw: string): Input {
  const rules = raw
    .split("\n")
    .map((text) => text.trim())
    .map((text, index): Rule | undefined => {
      if (text.length === 0) return undefined;
      const line = index + 1;
      let match = AT.exec(text);
      if (match) return { kind: "at", name: match[1]!, line, at: [Number(match[2]), Number(match[3])] };
      match = OFFSET.exec(text);
      if (match) return { kind: "offset", name: match[1]!, line, from: match[4]!, by: [Number(match[2]), Number(match[3])] };
      match = BETWEEN.exec(text);
      if (match) return { kind: "between", name: match[1]!, line, ends: [match[2]!, match[3]!] };
      throw new Error(`line ${line}: "${text}" is not a location instruction`);
    })
    .filter((rule) => rule !== undefined);
  for (const rule of rules) {
    if (dependencies(rule).includes(rule.name)) throw new Error(`line ${rule.line}: ${rule.name} is described by itself`);
  }
  if (rules.length === 0) throw new Error("no instructions");
  return rules;
}

/** The locations an instruction needs, each once. */
export function dependencies(rule: Rule): string[] {
  if (rule.kind === "at") return [];
  if (rule.kind === "offset") return [rule.from];
  return [...new Set(rule.ends)];
}

/** Pipes of an instruction, from each location it needs to the one it describes. */
const pipesOf = (rule: Rule): [string, string][] => dependencies(rule).map((name) => [name, rule.name]);

/** Where an instruction puts its location, once its dependencies are known. */
function place(rule: Rule, known: Map<string, Point>): Point {
  if (rule.kind === "at") return rule.at;
  if (rule.kind === "offset") {
    const [x, y] = known.get(rule.from)!;
    return [x + rule.by[0], y + rule.by[1]];
  }
  const [x1, y1] = known.get(rule.ends[0])!;
  const [x2, y2] = known.get(rule.ends[1])!;
  return [(x1 + x2) / 2, (y1 + y2) / 2];
}

/** The answer: a location on whole coordinates. Others may fall halfway between two. */
function answer(name: string, [x, y]: Point): Answer {
  if (!Number.isInteger(x) || !Number.isInteger(y)) throw new Error(`${name} is at ${x},${y}, not on whole coordinates`);
  return `${x},${y}`;
}

/**
 * Locates `target` by following the instructions. Walks back from it through every
 * instruction to the locations it could depend on, then places them forward: an instruction
 * fires once all its dependencies are known, so instructions that lead to unknown locations,
 * or round in a cycle, never fire. A second instruction for a known location must agree with
 * the first.
 */
export function* follow(rules: Input, target: string): Generator<Step, Answer, void> {
  const byName = new Map<string, Rule[]>();
  for (const rule of rules) {
    const list = byName.get(rule.name);
    if (list) list.push(rule);
    else byName.set(rule.name, [rule]);
  }
  if (!byName.has(target)) throw new Error(`no instruction describes ${target}`);

  const traced = new Set([target]);
  const stack = [target];
  while (stack.length > 0) {
    for (const rule of byName.get(stack.pop()!) ?? []) {
      for (const name of dependencies(rule)) {
        if (traced.has(name)) continue;
        traced.add(name);
        stack.push(name);
      }
    }
  }

  // Instructions for traced locations, each waiting for its dependencies to be known.
  const waiting = new Map<string, Rule[]>();
  const pending = new Map<Rule, number>();
  const ready: Rule[] = [];
  for (const rule of rules) {
    if (!traced.has(rule.name)) continue;
    const needs = dependencies(rule);
    pending.set(rule, needs.length);
    if (needs.length === 0) ready.push(rule);
    for (const name of needs) {
      const list = waiting.get(name);
      if (list) list.push(rule);
      else waiting.set(name, [rule]);
    }
  }

  const known = new Map<string, Point>();
  for (let head = 0; head < ready.length; head++) {
    const rule = ready[head]!;
    const at = place(rule, known);
    const earlier = known.get(rule.name);
    if (earlier) {
      if (earlier[0] !== at[0] || earlier[1] !== at[1]) {
        throw new Error(`line ${rule.line}: ${rule.name} is at ${at.join(",")}, but also at ${earlier.join(",")}`);
      }
      continue;
    }
    known.set(rule.name, at);
    yield { rule, placed: [{ name: rule.name, at, how: rule.kind }], pipes: pipesOf(rule), known: known.size, total: traced.size };
    if (rule.name === target) return answer(target, at);
    for (const next of waiting.get(rule.name) ?? []) {
      const left = pending.get(next)! - 1;
      pending.set(next, left);
      if (left === 0) ready.push(next);
    }
  }
  throw new Error(`the instructions never reach ${target}`);
}

/** An exact fraction, kept in lowest terms with a positive denominator. */
type Fraction = [bigint, bigint];
const ZERO: Fraction = [0n, 1n];

function fraction(numerator: bigint, denominator = 1n): Fraction {
  if (denominator < 0n) [numerator, denominator] = [-numerator, -denominator];
  let [a, b] = [numerator < 0n ? -numerator : numerator, denominator];
  while (b !== 0n) [a, b] = [b, a % b];
  return a === 0n ? ZERO : [numerator / a, denominator / a];
}
const minus = (a: Fraction, b: Fraction) => fraction(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
const times = (a: Fraction, b: Fraction) => fraction(a[0] * b[0], a[1] * b[1]);
const over = (a: Fraction, b: Fraction) => fraction(a[0] * b[1], a[1] * b[0]);

/** A linear equation: the sum of coefficient times location equals `sum`, on each axis. */
type Equation = { terms: Map<string, Fraction>; sum: [Fraction, Fraction] };

/** An instruction as an equation: X = c; Y − X = d; 2Z − X − Y = 0. */
function equationOf(rule: Rule): Equation {
  const terms = new Map<string, Fraction>();
  const add = (name: string, value: bigint) => {
    const [numerator] = terms.get(name) ?? ZERO;
    if (numerator + value === 0n) terms.delete(name);
    else terms.set(name, fraction(numerator + value));
  };
  if (rule.kind === "at") {
    add(rule.name, 1n);
    return { terms, sum: [fraction(BigInt(rule.at[0])), fraction(BigInt(rule.at[1]))] };
  }
  if (rule.kind === "offset") {
    add(rule.name, 1n);
    add(rule.from, -1n);
    return { terms, sum: [fraction(BigInt(rule.by[0])), fraction(BigInt(rule.by[1]))] };
  }
  add(rule.name, 2n);
  add(rule.ends[0], -1n);
  add(rule.ends[1], -1n);
  return { terms, sum: [ZERO, ZERO] };
}

/** Subtracts `factor` times `row` from `into`. */
function eliminate(into: Equation, row: Equation, factor: Fraction) {
  for (const [name, value] of row.terms) {
    const next = minus(into.terms.get(name) ?? ZERO, times(factor, value));
    if (next[0] === 0n) into.terms.delete(name);
    else into.terms.set(name, next);
  }
  into.sum = [minus(into.sum[0], times(factor, row.sum[0])), minus(into.sum[1], times(factor, row.sum[1]))];
}

/**
 * Locates `target` by solving the instructions as a system of linear equations, one per
 * instruction and axis; both axes share the coefficients. Reads first any instruction
 * with at most one unknown location, forward or back; when none is left, the next instruction
 * connected to `target`, in breadth-first order from it. Keeps the system in reduced row
 * echelon form, with exact fractions: a location is fixed when its row has no other unknown.
 * An instruction that reduces to 0 = c contradicts the ones before it.
 */
export function* solve(rules: Input, target: string): Generator<Step, Answer, void> {
  const byName = new Map<string, Rule[]>();
  const namesOf = (rule: Rule) => [...new Set([rule.name, ...dependencies(rule)])];
  for (const rule of rules) {
    for (const name of namesOf(rule)) {
      const list = byName.get(name);
      if (list) list.push(rule);
      else byName.set(name, [rule]);
    }
  }
  if (!byName.has(target)) throw new Error(`no instruction mentions ${target}`);

  // The instructions connected to the target, nearest first.
  const seen = new Set([target]);
  const order: Rule[] = [];
  const queued = new Set<Rule>();
  for (let names = [target], head = 0; head < names.length; head++) {
    for (const rule of byName.get(names[head]!)!) {
      if (queued.has(rule)) continue;
      queued.add(rule);
      order.push(rule);
      for (const name of namesOf(rule)) {
        if (seen.has(name)) continue;
        seen.add(name);
        names.push(name);
      }
    }
  }

  const pivots = new Map<string, Equation>();
  const known = new Map<string, Point>();
  // Unknown locations left in each instruction, to draw its pipes once they are all placed.
  const missing = new Map(order.map((rule) => [rule, namesOf(rule).length]));

  const read = new Set<Rule>();
  const ready = order.filter((rule) => missing.get(rule)! <= 1);
  let head = 0;
  let next = 0;
  while (read.size < order.length) {
    while (head < ready.length && read.has(ready[head]!)) head++;
    while (read.has(order[next]!)) next++;
    const rule = head < ready.length ? ready[head++]! : order[next]!;
    read.add(rule);
    const row = equationOf(rule);
    for (const [name, pivot] of pivots) {
      const factor = row.terms.get(name);
      if (factor) eliminate(row, pivot, factor);
    }
    const placed: Placement[] = [];
    const pipes: [string, string][] = [];
    // The instruction places its own location directly when that is all it leaves unknown.
    const unknown = namesOf(rule).filter((name) => !known.has(name));
    const single = unknown.length === 1 ? unknown[0] : undefined;
    if (row.terms.size === 0) {
      if (row.sum[0][0] !== 0n || row.sum[1][0] !== 0n) throw new Error(`line ${rule.line} contradicts the instructions before it`);
    } else {
      const [name, lead] = row.terms.entries().next().value!;
      for (const [other, value] of row.terms) row.terms.set(other, over(value, lead));
      row.sum = [over(row.sum[0], lead), over(row.sum[1], lead)];
      for (const pivot of pivots.values()) {
        const factor = pivot.terms.get(name);
        if (factor) eliminate(pivot, row, factor);
      }
      pivots.set(name, row);

      for (const [location, pivot] of pivots) {
        if (known.has(location) || pivot.terms.size !== 1) continue;
        // A fraction with a small power of two below, which a number holds exactly.
        const [[x, xd], [y, yd]] = pivot.sum;
        const at: Point = [Number(x) / Number(xd), Number(y) / Number(yd)];
        known.set(location, at);
        placed.push({ name: location, at, how: location !== single ? "solved" : location === rule.name ? rule.kind : "back" });
        for (const other of byName.get(location)!) {
          if (!missing.has(other)) continue;
          const left = missing.get(other)! - 1;
          missing.set(other, left);
          if (left === 0) pipes.push(...pipesOf(other));
          if (left <= 1 && !read.has(other)) ready.push(other);
        }
      }
    }
    // Instructions that fix nothing only grow the system; the next step counts them as read.
    if (placed.length > 0) {
      yield { rule, placed, pipes, known: known.size, total: seen.size, solve: { read: read.size, rules: order.length, rank: pivots.size } };
    }
    const found = known.get(target);
    if (found) return answer(target, found);
  }
  throw new Error(`the instructions do not fix ${target}`);
}

export const part1: Solver<Input, Step> = (rules) => follow(rules, SHOVEL);
export const part2: Solver<Input, Step> = (rules) => solve(rules, BARREL);
