import type { Answer, Solver } from "../../engine/types.ts";

export type Anchor = { light: number; x: number; y: number };

/** Where the manual puts lights 1, 2 and 3, and the light whose place part 2 asks for. */
export const ANCHORS: readonly Anchor[] = [
  { light: 1, x: 47, y: 30 },
  { light: 2, x: 29, y: 59 },
  { light: 3, x: 56, y: 35 },
];
export const TARGET = 2026;

/** Lights by ID, each with the lights it is wired to. */
export type Input = Map<number, number[]>;

/**
 * `reach`: the wave from corner `corner` (an index in `corners`, an array shared by every step)
 * reaches `lights`, the lights `distance` wires away from it. `orient`: symmetry `symmetry` is tried, with the
 * offset that puts light 1 on its anchor; `fits` tells, for each anchor, whether its light lands
 * on it, and `target` is where light 2026 lands.
 */
export type Step =
  | { type: "reach"; side: number; corners: number[]; corner: number; distance: number; lights: number[] }
  | {
      type: "orient";
      side: number;
      symmetry: number;
      offset: [number, number];
      fits: boolean[];
      target: [number, number];
    };

/** One line per light: its ID, a dash and the IDs it is wired to, separated by commas. */
export function parse(raw: string): Input {
  const wires: Input = new Map();
  const link = (a: number, b: number) => {
    const list = wires.get(a);
    if (list) list.push(b);
    else wires.set(a, [b]);
  };
  raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .forEach((line, index) => {
      const match = /^(\d+)-(\d+(?:,\d+)*)$/.exec(line);
      if (!match) throw new Error(`line ${index + 1}: "${line}" is not a light and its wires`);
      const light = Number(match[1]);
      for (const other of match[2]!.split(",").map(Number)) {
        if (other === light) throw new Error(`line ${index + 1}: light ${light} is wired to itself`);
        link(light, other);
        link(other, light);
      }
    });
  if (wires.size === 0) throw new Error("no lights");
  return wires;
}

/**
 * The side of the square grid, with its corners in order of ID: the only lights with two
 * wires. Checks the counts a square grid of side n must have: n² lights, 2·n·(n − 1) wires.
 */
function measure(wires: Input): { side: number; corners: number[] } {
  const side = Math.round(Math.sqrt(wires.size));
  if (side < 2 || side * side !== wires.size) throw new Error(`${wires.size} lights do not make a square grid`);
  let ends = 0;
  for (const list of wires.values()) ends += list.length;
  if (ends / 2 !== 2 * side * (side - 1)) throw new Error(`${ends / 2} wires do not fit a grid of side ${side}`);
  const corners = [...wires].filter(([, list]) => list.length === 2).map(([light]) => light);
  if (corners.length !== 4) throw new Error(`${corners.length} lights with two wires, not 4 corners`);
  return { side, corners: corners.sort((a, b) => a - b) };
}

/** Breadth first from corner `corner`, one front at a time: yields the lights at each distance and returns every distance. */
function* wave(wires: Input, side: number, corners: number[], corner: number): Generator<Step, Map<number, number>, void> {
  const start = corners[corner]!;
  const distances = new Map([[start, 0]]);
  let front = [start];
  for (let distance = 0; front.length > 0; distance++) {
    yield { type: "reach", side, corners, corner, distance, lights: front };
    const next: number[] = [];
    for (const light of front) {
      for (const other of wires.get(light)!) {
        if (distances.has(other)) continue;
        distances.set(other, distance + 1);
        next.push(other);
      }
    }
    front = next;
  }
  if (distances.size !== wires.size) throw new Error(`corner ${start} reaches ${distances.size} of ${wires.size} lights`);
  return distances;
}

/**
 * Symmetry s of the square: a mirror across the first axis when s ≥ 4, then s mod 4 turns
 * of a quarter, each (x, y) → (−y, x).
 */
export function apply(symmetry: number, [x, y]: readonly [number, number]): [number, number] {
  if (symmetry >= 4) y = -y;
  for (let turn = 0; turn < symmetry % 4; turn++) [x, y] = [-y, x];
  return [x + 0, y + 0];
}

/** The middle light is n − 1 wires from every corner, and no other light is. */
export const part1: Solver<Input, Step> = function* (wires) {
  const { side, corners } = measure(wires);
  if (side % 2 === 0) throw new Error(`a grid of side ${side} has no middle light`);
  const all: Map<number, number>[] = [];
  for (let corner = 0; corner < 4; corner++) all.push(yield* wave(wires, side, corners, corner));
  const middle = [...wires.keys()].filter((light) => all.every((distances) => distances.get(light) === side - 1));
  if (middle.length !== 1) throw new Error(`${middle.length} lights are halfway from every corner`);
  return middle[0]!;
};

/**
 * Corner A sits at row 0 and column 0, and B, the first corner n − 1 wires from A, at row 0
 * and column n − 1. A light d_A wires from A and d_B from B is in column (d_A − d_B + n − 1) / 2,
 * row d_A − column. Then every symmetry is tried, moved so that light 1 lands on its anchor,
 * until lights 2 and 3 land on theirs too. Three anchors not on one line allow one symmetry
 * at most.
 */
export function* orient(wires: Input, anchors: readonly Anchor[], target: number): Generator<Step, Answer, void> {
  const { side, corners } = measure(wires);
  for (const light of [...anchors.map((anchor) => anchor.light), target]) {
    if (!wires.has(light)) throw new Error(`there is no light ${light}`);
  }
  const fromA = yield* wave(wires, side, corners, 0);
  const b = corners.findIndex((corner) => fromA.get(corner) === side - 1);
  const fromB = yield* wave(wires, side, corners, b);

  const place = new Map<number, [number, number]>();
  const taken = new Set<number>();
  for (const [light, a] of fromA) {
    const column = (a - fromB.get(light)! + side - 1) / 2;
    const row = a - column;
    if (!Number.isInteger(column) || row < 0 || row >= side || column < 0 || column >= side) {
      throw new Error(`light ${light} falls outside the grid`);
    }
    taken.add(row * side + column);
    place.set(light, [row, column]);
  }
  if (taken.size !== wires.size) throw new Error("two lights fall on the same place");
  for (const [light, list] of wires) {
    const [row, column] = place.get(light)!;
    for (const other of list) {
      const [r, c] = place.get(other)!;
      if (Math.abs(row - r) + Math.abs(column - c) !== 1) throw new Error(`lights ${light} and ${other} are wired but not adjacent`);
    }
  }

  for (let symmetry = 0; symmetry < 8; symmetry++) {
    const [first] = anchors;
    const [x1, y1] = apply(symmetry, place.get(first!.light)!);
    const offset: [number, number] = [first!.x - x1, first!.y - y1];
    const land = (light: number): [number, number] => {
      const [x, y] = apply(symmetry, place.get(light)!);
      return [x + offset[0], y + offset[1]];
    };
    const fits = anchors.map(({ light, x, y }) => {
      const [u, v] = land(light);
      return u === x && v === y;
    });
    const landed = land(target);
    yield { type: "orient", side, symmetry, offset, fits, target: landed };
    if (fits.every(Boolean)) return landed.join(",");
  }
  throw new Error("no orientation puts every anchored light on its anchor");
}

/** The anchors and the light asked for are the ones the puzzle states. */
export const part2: Solver<Input, Step> = (wires) => orient(wires, ANCHORS, TARGET);
