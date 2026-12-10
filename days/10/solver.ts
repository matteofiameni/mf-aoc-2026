import type { Answer, Solver } from "../../engine/types.ts";

export const CRYSTAL = "#";
export const PATH = ".";
export const ROBOT = "@";
export const SHELTER = "S";

/** Instructions in the order of their letters: up, down, left, right. */
export const DIRECTIONS = "UDLR";
const DR = [-1, 1, 0, 0];
const DC = [0, 0, -1, 1];

/** A region as its rows, with its robots as cells (row × width + column) in reading order. */
export type Region = { rows: string[]; height: number; width: number; robots: number[] };
export type Input = { regions: Region[] };

/**
 * Every run starts with `regions`, the maps the report and the scene start from.
 *
 * Part 1 yields one `move` per instruction sent to a single robot, `robot` indexing the robots
 * of its region. Part 2 yields one `plan` per region once its search is over, with the states
 * it `expanded` and the `bound` its estimate gave at the start, then one `broadcast` per
 * instruction sent to every robot of the region. `dir` indexes DIRECTIONS.
 */
export type Step =
  | { kind: "regions"; regions: string[][] }
  | { kind: "move"; region: number; robot: number; dir: number }
  | { kind: "plan"; region: number; expanded: number; bound: number; length: number }
  | { kind: "broadcast"; region: number; dir: number };

const TILES = new Set([CRYSTAL, PATH, ROBOT, SHELTER]);

/** The cell one instruction leads to from `cell`, or `cell` itself if a crystal or the edge is in the way. */
export function moveFrom({ rows, height, width }: Pick<Region, "rows" | "height" | "width">, cell: number, dir: number): number {
  const row = Math.floor(cell / width) + DR[dir]!;
  const column = (cell % width) + DC[dir]!;
  if (row < 0 || column < 0 || row >= height || column >= width || rows[row]![column] === CRYSTAL) return cell;
  return row * width + column;
}

const isShelter = ({ rows, width }: Region, cell: number) => rows[Math.floor(cell / width)]![cell % width] === SHELTER;

/** The cells a robot can reach from `start`, in breadth-first order. */
function areaOf(region: Region, start: number): number[] {
  const seen = new Set([start]);
  const order = [start];
  for (let head = 0; head < order.length; head++) {
    for (let dir = 0; dir < 4; dir++) {
      const next = moveFrom(region, order[head]!, dir);
      if (!seen.has(next)) {
        seen.add(next);
        order.push(next);
      }
    }
  }
  return order;
}

const place = (cell: number, width: number) => `row ${Math.floor(cell / width) + 1}, column ${(cell % width) + 1}`;

/**
 * Reads the regions, separated by blank lines. Each robot must have an area of its own with at
 * least one shelter in it, as in the puzzle: robots then never meet, and every one has a shelter
 * no other robot can take.
 */
export function parse(raw: string): Input {
  const blocks = raw
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0),
    )
    .filter((rows) => rows.length > 0);
  if (blocks.length === 0) throw new Error("there are no regions");
  const regions = blocks.map((rows, index) => {
    const name = `region ${index + 1}`;
    const width = rows[0]!.length;
    const robots: number[] = [];
    rows.forEach((row, r) => {
      if (row.length !== width) throw new Error(`${name}: row ${r + 1} has ${row.length} tiles, not ${width}`);
      [...row].forEach((tile, c) => {
        if (!TILES.has(tile)) throw new Error(`${name}: "${tile}" in row ${r + 1} is not a tile`);
        if (tile === ROBOT) robots.push(r * width + c);
      });
    });
    if (robots.length === 0) throw new Error(`${name} has no robots`);
    const region: Region = { rows, height: rows.length, width, robots };
    const owner = new Map<number, number>();
    for (const robot of robots) {
      const area = areaOf(region, robot);
      for (const cell of area) {
        const other = owner.get(cell);
        if (other !== undefined) throw new Error(`${name}: the robots at ${place(other, width)} and ${place(robot, width)} share an area`);
        owner.set(cell, robot);
      }
      if (!area.some((cell) => isShelter(region, cell))) throw new Error(`${name}: the robot at ${place(robot, width)} cannot reach a shelter`);
    }
    return region;
  });
  return { regions };
}

/** The first step of every run. */
const start = ({ regions }: Input): Step => ({ kind: "regions", regions: regions.map((region) => region.rows) });

/**
 * Each robot has its own area, so the fewest instructions for a region are the sum of each
 * robot's shortest path to its nearest shelter, found breadth-first. The answer is the product
 * over the regions.
 */
export const part1: Solver<Input, Step> = function* (input): Generator<Step, Answer, void> {
  yield start(input);
  let product = 1;
  for (const [index, region] of input.regions.entries()) {
    let total = 0;
    for (const [robot, from] of region.robots.entries()) {
      const path = shortestPath(region, from);
      total += path.length;
      for (const dir of path) yield { kind: "move", region: index, robot, dir };
    }
    product *= total;
  }
  return product;
};

/** The instructions of a shortest path from `from` to the nearest shelter. */
function shortestPath(region: Region, from: number): number[] {
  const came = new Map<number, [number, number]>([[from, [-1, -1]]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head]!;
    if (isShelter(region, cell)) {
      const path: number[] = [];
      for (let at = cell; at !== from; ) {
        const [previous, dir] = came.get(at)!;
        path.push(dir);
        at = previous;
      }
      return path.reverse();
    }
    for (let dir = 0; dir < 4; dir++) {
      const next = moveFrom(region, cell, dir);
      if (!came.has(next)) {
        came.set(next, [cell, dir]);
        queue.push(next);
      }
    }
  }
  throw new Error("no shelter in reach");
}

/** A robot's area numbered from 0: the move table, the predecessors of each cell by instruction, the shelters. */
type Area = { cells: number[]; next: Int32Array; previous: number[][]; shelter: Uint8Array };

function areaTables(region: Region, robot: number): Area {
  const cells = areaOf(region, robot);
  const local = new Map(cells.map((cell, i) => [cell, i]));
  const next = new Int32Array(cells.length * 4);
  const previous: number[][] = Array.from({ length: cells.length * 4 }, () => []);
  const shelter = new Uint8Array(cells.length);
  cells.forEach((cell, i) => {
    shelter[i] = isShelter(region, cell) ? 1 : 0;
    for (let dir = 0; dir < 4; dir++) {
      const j = local.get(moveFrom(region, cell, dir))!;
      next[i * 4 + dir] = j;
      previous[j * 4 + dir]!.push(i);
    }
  });
  return { cells, next, previous, shelter };
}

/**
 * Exact fewest broadcasts for two robots alone, from every pair of their cells, by a search
 * backwards from every pair of shelters. A single robot is its own pair.
 */
function pairTable(a: Area, b: Area): Int32Array {
  const nb = b.cells.length;
  const dist = new Int32Array(a.cells.length * nb).fill(-1);
  const queue = new Int32Array(dist.length);
  let tail = 0;
  for (let i = 0; i < a.cells.length; i++) {
    if (!a.shelter[i]) continue;
    for (let j = 0; j < nb; j++) {
      if (b.shelter[j] && (a !== b || i === j)) {
        dist[i * nb + j] = 0;
        queue[tail++] = i * nb + j;
      }
    }
  }
  for (let head = 0; head < tail; head++) {
    const state = queue[head]!;
    const i = Math.floor(state / nb);
    const j = state % nb;
    for (let dir = 0; dir < 4; dir++) {
      for (const p of a.previous[i * 4 + dir]!) {
        for (const q of b.previous[j * 4 + dir]!) {
          // A robot paired with itself must stay on the diagonal.
          if (a === b && p !== q) continue;
          const before = p * nb + q;
          if (dist[before]! < 0) {
            dist[before] = dist[state]! + 1;
            queue[tail++] = before;
          }
        }
      }
    }
  }
  return dist;
}

/** Binary heap of search nodes, smallest estimate first and, among equals, the deepest. */
class Frontier {
  private items: { f: number; g: number; key: number | string }[] = [];
  get size() {
    return this.items.length;
  }
  private before(a: number, b: number) {
    const x = this.items[a]!;
    const y = this.items[b]!;
    return x.f < y.f || (x.f === y.f && x.g > y.g);
  }
  private swap(a: number, b: number) {
    [this.items[a], this.items[b]] = [this.items[b]!, this.items[a]!];
  }
  push(item: { f: number; g: number; key: number | string }) {
    this.items.push(item);
    for (let i = this.items.length - 1; i > 0; ) {
      const parent = (i - 1) >> 1;
      if (!this.before(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }
  pop() {
    const top = this.items[0]!;
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let best = i;
        if (l < this.items.length && this.before(l, best)) best = l;
        if (r < this.items.length && this.before(r, best)) best = r;
        if (best === i) break;
        this.swap(i, best);
        i = best;
      }
    }
    return top;
  }
}

/**
 * The fewest broadcasts that put every robot of a region in a shelter at once, by A* over the
 * positions of all its robots together. The estimate is the largest exact distance over every
 * pair of robots: a pair alone never needs more than the whole group, and one broadcast brings
 * a pair at most one closer, so the first goal taken from the frontier is the fewest.
 */
export function broadcasts(region: Region): { path: number[]; expanded: number; bound: number } {
  const areas = region.robots.map((robot) => areaTables(region, robot));
  const n = areas.length;
  const pairs: { a: number; b: number; dist: Int32Array; width: number }[] = [];
  if (n === 1) pairs.push({ a: 0, b: 0, dist: pairTable(areas[0]!, areas[0]!), width: areas[0]!.cells.length });
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) pairs.push({ a, b, dist: pairTable(areas[a]!, areas[b]!), width: areas[b]!.cells.length });
  }
  const estimate = (state: Int32Array) => {
    let most = 0;
    for (const { a, b, dist, width } of pairs) {
      const d = dist[state[a]! * width + state[b]!]!;
      if (d < 0) return Infinity;
      if (d > most) most = d;
    }
    return most;
  };

  // Positions as one number in mixed radix while it fits a double exactly, else as text.
  const exact = areas.reduce((space, area) => space * area.cells.length, 1) <= Number.MAX_SAFE_INTEGER;
  const keyOf = (state: Int32Array): number | string => {
    if (!exact) return state.join(",");
    let key = 0;
    for (let i = 0; i < n; i++) key = key * areas[i]!.cells.length + state[i]!;
    return key;
  };

  const first = new Int32Array(n);
  const bound = estimate(first);
  if (bound === Infinity) throw new Error("the robots can never all be in shelters at once");
  const nodes = new Map<number | string, { state: Int32Array; g: number; parent: number | string | null; dir: number }>();
  const firstKey = keyOf(first);
  nodes.set(firstKey, { state: first, g: 0, parent: null, dir: -1 });
  const frontier = new Frontier();
  frontier.push({ f: bound, g: 0, key: firstKey });
  let expanded = 0;
  while (frontier.size > 0) {
    const { g, key } = frontier.pop();
    const node = nodes.get(key)!;
    if (g > node.g) continue;
    if (node.state.every((cell, i) => areas[i]!.shelter[cell])) {
      const path: number[] = [];
      for (let at = node; at.parent !== null; at = nodes.get(at.parent)!) path.push(at.dir);
      return { path: path.reverse(), expanded, bound };
    }
    expanded++;
    for (let dir = 0; dir < 4; dir++) {
      const state = node.state.map((cell, i) => areas[i]!.next[cell * 4 + dir]!);
      const h = estimate(state);
      if (h === Infinity) continue;
      const k = keyOf(state);
      const known = nodes.get(k);
      if (known && known.g <= g + 1) continue;
      nodes.set(k, { state, g: g + 1, parent: key, dir });
      frontier.push({ f: g + 1 + h, g: g + 1, key: k });
    }
  }
  throw new Error("the robots can never all be in shelters at once");
}

/** Every instruction goes to all the robots of a region; each moves if it can. */
export const part2: Solver<Input, Step> = function* (input): Generator<Step, Answer, void> {
  yield start(input);
  let product = 1;
  for (const [index, region] of input.regions.entries()) {
    let found;
    try {
      found = broadcasts(region);
    } catch (cause) {
      throw new Error(`region ${index + 1}: ${cause instanceof Error ? cause.message : cause}`);
    }
    const { path, expanded, bound } = found;
    yield { kind: "plan", region: index, expanded, bound, length: path.length };
    for (const dir of path) yield { kind: "broadcast", region: index, dir };
    product *= path.length;
  }
  return product;
};
