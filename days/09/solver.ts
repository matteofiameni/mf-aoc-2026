import type { Answer, Solver } from "../../engine/types.ts";

/** Sides of a tile, as bits: north, east, south, west. Side k faces side (k + 2) % 4 of its neighbour. */
export const SIDES = 4;
const NORTH = 1;
const EAST = 2;
const SOUTH = 4;
const WEST = 8;

/** The six traces, each with the two sides it connects and its base print time in microseconds. */
export const TRACES = [
  { tile: "|", sides: NORTH | SOUTH, time: 2 },
  { tile: "-", sides: EAST | WEST, time: 3 },
  { tile: "F", sides: EAST | SOUTH, time: 5 },
  { tile: "7", sides: SOUTH | WEST, time: 7 },
  { tile: "L", sides: NORTH | EAST, time: 11 },
  { tile: "J", sides: NORTH | WEST, time: 13 },
] as const;

export const OBSTRUCTION = "#";
export const DAMAGED = ".";
/** Every trace still possible, as a set of indexes into TRACES. */
const ANY = (1 << TRACES.length) - 1;

const traceOf = new Map<string, number>(TRACES.map(({ tile }, i) => [tile, i]));
const bySides = new Map<number, number>(TRACES.map(({ sides }, i) => [sides, i]));

/** The board as its rows of tiles. */
export type Input = { rows: string[]; height: number; width: number };

/**
 * Every run starts with `board`, which the report and the scene start from.
 *
 * Part 1 yields one `deduce` per damaged trace whose shape becomes certain: `trace` indexes
 * TRACES. Part 2 yields one `wire` per connection laid between two neighbouring tiles, at the
 * `depth` of the guesses it rests on; a `guess` is a wire laid on trial. A `retreat` takes
 * back every wire deeper than `depth`, when a guess led to a contradiction.
 */
export type Step =
  | { kind: "board"; rows: string[] }
  | { kind: "deduce"; cell: number; trace: number }
  | { kind: "wire"; from: number; to: number; depth: number; guess: boolean }
  | { kind: "retreat"; depth: number };

const TILES = new Set([OBSTRUCTION, DAMAGED, ...traceOf.keys()]);

export function parse(raw: string): Input {
  const rows = raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (rows.length === 0) throw new Error("the board is empty");
  const width = rows[0]!.length;
  rows.forEach((row, r) => {
    if (row.length !== width) throw new Error(`row ${r + 1} has ${row.length} tiles, not ${width}`);
    const odd = [...row].find((tile) => !TILES.has(tile));
    if (odd !== undefined) throw new Error(`"${odd}" in row ${r + 1} is not a tile`);
  });
  return { rows, height: rows.length, width };
}

/** Print time of a trace at a cell: the base time times 1 + row + 1000 × column. */
export const printTime = (trace: number, cell: number, width: number) =>
  TRACES[trace]!.time * (1 + Math.floor(cell / width) + 1000 * (cell % width));

/** The neighbour of `cell` across `side`, or -1 past the edge of the board. */
export function neighbour(cell: number, side: number, { height, width }: Input): number {
  const row = Math.floor(cell / width);
  const column = cell % width;
  if (side === 0) return row > 0 ? cell - width : -1;
  if (side === 1) return column < width - 1 ? cell + 1 : -1;
  if (side === 2) return row < height - 1 ? cell + width : -1;
  return column > 0 ? cell - 1 : -1;
}

const tileAt = ({ rows, width }: Input, cell: number) => rows[Math.floor(cell / width)]![cell % width]!;

/** The trace of a single-element set, or -1. */
const only = (set: number) => (set !== 0 && (set & (set - 1)) === 0 ? Math.log2(set) : -1);

/**
 * Keeps, for each tile, the traces it could still be, and drops a trace as soon as one side
 * disagrees with every trace left to the neighbour on that side. The edge of the board and the
 * obstructions take no connection. A trace that stays alone is deduced.
 */
export const part1: Solver<Input, Step> = function* (input): Generator<Step, Answer, void> {
  const { rows, height, width } = input;
  yield { kind: "board", rows };
  const cells = height * width;
  const sets = new Int32Array(cells);
  let total = 0;
  for (let cell = 0; cell < cells; cell++) {
    const tile = tileAt(input, cell);
    sets[cell] = tile === OBSTRUCTION ? 0 : tile === DAMAGED ? ANY : 1 << traceOf.get(tile)!;
    if (tile !== OBSTRUCTION && tile !== DAMAGED) total += printTime(traceOf.get(tile)!, cell, width);
  }

  // Whether some trace left at `cell` connects across `side` (connects = true) or not (false).
  const allows = (cell: number, side: number, connects: boolean) => {
    for (let trace = 0; trace < TRACES.length; trace++) {
      if (sets[cell]! & (1 << trace) && ((TRACES[trace]!.sides >> side) & 1) === Number(connects)) return true;
    }
    return false;
  };

  const queue = Array.from({ length: cells }, (_, cell) => cell);
  const queued = new Uint8Array(cells).fill(1);
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head]!;
    queued[cell] = 0;
    const set = sets[cell]!;
    if (set === 0) continue;
    let kept = 0;
    for (let trace = 0; trace < TRACES.length; trace++) {
      if (!(set & (1 << trace))) continue;
      let fits = true;
      for (let side = 0; side < SIDES && fits; side++) {
        const connects = ((TRACES[trace]!.sides >> side) & 1) === 1;
        const other = neighbour(cell, side, input);
        fits = other < 0 || sets[other] === 0 ? !connects : allows(other, (side + 2) % SIDES, connects);
      }
      if (fits) kept |= 1 << trace;
    }
    if (kept === set) continue;
    if (kept === 0) throw new Error(`no trace fits at row ${Math.floor(cell / width) + 1}, column ${(cell % width) + 1}`);
    sets[cell] = kept;
    const trace = only(kept);
    if (trace >= 0) {
      total += printTime(trace, cell, width);
      yield { kind: "deduce", cell, trace };
    }
    for (let side = 0; side < SIDES; side++) {
      const other = neighbour(cell, side, input);
      if (other >= 0 && sets[other] !== 0 && !queued[other]) {
        queued[other] = 1;
        queue.push(other);
      }
    }
  }
  return total;
};

/** Wires: 0 not yet known, 1 laid, -1 ruled out. `end` pairs the two ends of every open path. */
type State = { wires: Int8Array; end: Int32Array; laid: number };

/**
 * Lays the single closed loop through every trace. A wire joins two neighbours; every tile
 * that is not an obstruction takes exactly two. Propagation lays or rules out wires when a
 * tile has no choice left, and rules out any wire that would close a loop before the last.
 * When it stalls, the search guesses a wire at a path end with the fewest options, first laid,
 * then ruled out, and retreats from a contradiction.
 */
export const part2: Solver<Input, Step> = function* (input): Generator<Step, Answer, void> {
  const [loop] = yield* loops(input, 1);
  if (!loop) throw new Error("the traces cannot form a single loop");
  return loop.reduce((total, trace, cell) => (trace < 0 ? total : total + printTime(trace, cell, input.width)), 0);
};

/**
 * Searches for up to `limit` loops and returns them, each as the trace of every cell, -1 on
 * the obstructions. Part 2 stops at the first; a limit of 2 tells whether the loop is unique.
 */
export function* loops(input: Input, limit: number): Generator<Step, number[][], void> {
  const { rows, height, width } = input;
  yield { kind: "board", rows };
  const cells = height * width;
  const open = new Uint8Array(cells);
  let tiles = 0;
  for (let cell = 0; cell < cells; cell++) {
    if (tileAt(input, cell) !== OBSTRUCTION) {
      open[cell] = 1;
      tiles++;
    }
  }
  // Wire across `side` of `cell`: 2 × cell for east, 2 × cell + 1 for south.
  const wireOf = (cell: number, side: number) => {
    const other = neighbour(cell, side, input);
    if (other < 0) return -1;
    if (side === 1) return 2 * cell;
    if (side === 2) return 2 * cell + 1;
    return side === 0 ? 2 * other + 1 : 2 * other;
  };
  const endsOf = (wire: number) => {
    const a = wire >> 1;
    return [a, wire & 1 ? a + width : a + 1] as const;
  };

  const state: State = { wires: new Int8Array(2 * cells), end: Int32Array.from({ length: cells }, (_, i) => i), laid: 0 };
  let depth = 0;
  /** Wires laid since the last read of it, to be yielded. */
  let fresh: number[] = [];

  // Sets a wire and queues its two tiles; false on a contradiction.
  const set = (s: State, wire: number, value: 1 | -1, queue: number[]) => {
    const known = s.wires[wire]!;
    if (known !== 0) return known === value;
    s.wires[wire] = value;
    const [a, b] = endsOf(wire);
    if (value === 1) {
      const ea = s.end[a]!;
      const eb = s.end[b]!;
      // Joining the two ends of one path closes a loop, allowed only with every tile on it.
      if (ea === b) {
        if (s.laid + 1 !== tiles) return false;
      } else {
        s.end[ea] = eb;
        s.end[eb] = ea;
      }
      s.laid++;
      fresh.push(wire);
    }
    queue.push(a, b);
    return true;
  };

  const propagate = (s: State, queue: number[]) => {
    while (queue.length > 0) {
      const cell = queue.pop()!;
      if (!open[cell]) continue;
      let laid = 0;
      let unknown = 0;
      for (let side = 0; side < SIDES; side++) {
        const wire = wireOf(cell, side);
        if (wire < 0) continue;
        if (s.wires[wire] === 1) laid++;
        else if (s.wires[wire] === 0) unknown++;
      }
      if (laid > 2 || laid + unknown < 2) return false;
      if (unknown === 0) continue;
      const value = laid === 2 ? -1 : laid + unknown === 2 ? 1 : 0;
      for (let side = 0; side < SIDES; side++) {
        const wire = wireOf(cell, side);
        if (wire < 0 || s.wires[wire] !== 0) continue;
        if (value !== 0) {
          if (!set(s, wire, value, queue)) return false;
        } else if (laid === 1 && s.laid + 1 < tiles && neighbour(cell, side, input) === s.end[cell]) {
          if (!set(s, wire, -1, queue)) return false;
        }
      }
    }
    return true;
  };

  const queue: number[] = [];
  let ok = true;
  for (let cell = 0; cell < cells && ok; cell++) {
    const tile = tileAt(input, cell);
    for (let side = 0; side < SIDES && ok; side++) {
      const other = neighbour(cell, side, input);
      const sides = tile === OBSTRUCTION || tile === DAMAGED ? -1 : TRACES[traceOf.get(tile)!]!.sides;
      const connects = sides >= 0 && ((sides >> side) & 1) === 1;
      if (other < 0) {
        ok = !connects;
      } else if (!open[cell] || !open[other]) {
        ok = !connects && set(state, wireOf(cell, side), -1, queue);
      } else if (sides >= 0) {
        ok = set(state, wireOf(cell, side), connects ? 1 : -1, queue);
      }
    }
  }
  // Wires between two undamaged traces are on the board already; the rest are yielded.
  const given = (cell: number) => tileAt(input, cell) !== DAMAGED;
  fresh = fresh.filter((wire) => !endsOf(wire).every(given));
  if (!ok || !propagate(state, queue)) return [];

  function* drain(guess: number): Generator<Step, void, void> {
    for (const wire of fresh) {
      const [from, to] = endsOf(wire);
      yield { kind: "wire", from, to, depth, guess: wire === guess };
    }
    fresh = [];
  }

  // Path ends first, then the tile with the fewest unknown wires; -1 once every wire is known.
  const choose = (s: State) => {
    let best = -1;
    let fewest = SIDES + 1;
    for (let cell = 0; cell < cells; cell++) {
      if (!open[cell]) continue;
      let unknown = 0;
      let laid = 0;
      for (let side = 0; side < SIDES; side++) {
        const wire = wireOf(cell, side);
        if (wire < 0) continue;
        if (s.wires[wire] === 0) unknown++;
        else if (s.wires[wire] === 1) laid++;
      }
      if (unknown === 0) continue;
      const score = unknown - (laid === 1 ? 1 : 0);
      if (score < fewest) {
        fewest = score;
        best = cell;
      }
    }
    if (best < 0) return -1;
    for (let side = 0; side < SIDES; side++) {
      const wire = wireOf(best, side);
      if (wire >= 0 && s.wires[wire] === 0) return wire;
    }
    return -1;
  };

  const found: number[][] = [];
  const traces = (s: State) =>
    Array.from({ length: cells }, (_, cell) => {
      if (!open[cell]) return -1;
      let sides = 0;
      for (let side = 0; side < SIDES; side++) {
        const wire = wireOf(cell, side);
        if (wire >= 0 && s.wires[wire] === 1) sides |= 1 << side;
      }
      return bySides.get(sides)!;
    });

  function* search(s: State): Generator<Step, void, void> {
    yield* drain(-1);
    const wire = choose(s);
    if (wire < 0) {
      if (s.laid === tiles) found.push(traces(s));
      return;
    }
    for (const value of [1, -1] as const) {
      const trial: State = { wires: s.wires.slice(), end: s.end.slice(), laid: s.laid };
      const queue: number[] = [];
      depth++;
      const ok = set(trial, wire, value, queue) && propagate(trial, queue);
      yield* drain(wire);
      if (ok) yield* search(trial);
      depth--;
      if (found.length >= limit) return;
      fresh = [];
      yield { kind: "retreat", depth };
    }
  }

  yield* search(state);
  return found;
}

/** The trace that the two wires of `cell` form, from the sides they leave by. */
export const traceBySides = (sides: number) => bySides.get(sides) ?? -1;
