import type { Answer, Solver } from "../../engine/types.ts";

/** The workshop is a single room of this type, deployed in recursive mode. */
export const ROOT = "T";
/** Recursive expansions before every room is deployed in mundane mode. */
export const EXPANSIONS = 8;
/** Levels of blocks above the mundane rooms: the template of the root, then one per expansion. */
export const LEVELS = EXPANSIONS + 1;

/** Sides of a room, and the bit of each in a mask. */
export const LEFT = 0;
export const RIGHT = 1;
export const TOP = 2;
export const BOTTOM = 3;
export const SIDES = ["left", "right", "top", "bottom"] as const;
const OPPOSITE = [RIGHT, LEFT, BOTTOM, TOP];
const DR = [0, 0, -1, 1];
const DC = [-1, 1, 0, 0];

export interface Room {
  name: string;
  /** Recursive mode: the names of the rooms to deploy, row by row. */
  template: string[];
  /** Mundane mode: walls `#` and empty space `.`, row by row. */
  maze: string[];
}

export interface Input {
  rooms: Room[];
}

/** A doorway on the outer wall of a block: its side, and its cell along that side, from the top or the left. */
export interface Port {
  side: number;
  at: number;
}

/**
 * What the rest of the workshop needs to know about a block: the doorways on its outer walls
 * that lead to another of them, and the fewest steps between each pair inside the block.
 * Doorways that lead nowhere else are dead ends and are left out.
 */
export interface Summary {
  /** Cells along a side. */
  size: number;
  ports: Port[];
  dist: number[][];
}

/** A shortest way between two doorways of a block, as the doorways of its tiles it passes through, `tile * 4 + side`. */
export interface Route {
  from: number;
  to: number;
  steps: number;
  doors: Int32Array;
}

export type Step =
  /**
   * One block composed: the template of `room` at `level`, its tiles summarised at the level
   * below. `tiles` holds, per tile, the mask of sides whose doorways lead somewhere; `routes`
   * the shortest way between each pair of the block's own doorways.
   */
  | { kind: "block"; level: number; room: string; size: number; tiles: Uint8Array; names: string[]; ports: Port[]; routes: Route[] }
  /** The finale: the fewest steps from the leftmost column of the workshop to the rightmost. */
  | { kind: "cross"; level: number; room: string; size: number; tiles: Uint8Array; names: string[]; ports: Port[]; routes: Route[] };

const HEADER = /^Room "(.)":$/;

export function parse(raw: string): Input {
  const lines = raw.replace(/\r/g, "").split("\n").map((line) => line.trim());
  const rooms: Room[] = [];
  let i = 0;
  const skipBlank = () => {
    while (i < lines.length && lines[i] === "") i++;
  };
  const grid = (name: string, what: string, valid: RegExp) => {
    skipBlank();
    const rows: string[] = [];
    while (i < lines.length && lines[i] !== "") rows.push(lines[i++]!);
    if (rows.length === 0) throw new Error(`room "${name}" has no ${what}`);
    if (rows.some((row) => row.length !== rows.length)) throw new Error(`the ${what} of room "${name}" is not square`);
    if (rows.some((row) => !valid.test(row))) throw new Error(`the ${what} of room "${name}" has an unexpected character`);
    return rows;
  };
  skipBlank();
  while (i < lines.length) {
    const match = HEADER.exec(lines[i]!);
    if (!match) throw new Error(`line ${i + 1}: "${lines[i]}" is not a room name`);
    i++;
    const name = match[1]!;
    if (rooms.some((room) => room.name === name)) throw new Error(`room "${name}" appears twice`);
    rooms.push({ name, template: grid(name, "template", /^\S+$/), maze: grid(name, "map", /^[#.]+$/) });
    skipBlank();
  }
  if (rooms.length === 0) throw new Error("there are no rooms");
  const names = new Set(rooms.map((room) => room.name));
  if (!names.has(ROOT)) throw new Error(`there is no room "${ROOT}"`);
  const { template, maze } = rooms[0]!;
  for (const room of rooms) {
    if (room.template.length !== template.length) throw new Error(`the template of room "${room.name}" differs in size from the others`);
    if (room.maze.length !== maze.length) throw new Error(`the map of room "${room.name}" differs in size from the others`);
    for (const row of room.template) for (const name of row) if (!names.has(name)) throw new Error(`room "${room.name}" deploys an unknown room "${name}"`);
    doorways(room);
  }
  return { rooms };
}

/** The single opening on each outer wall of a room in mundane mode, by side. */
export function doorways({ name, maze }: Room): Port[] {
  const m = maze.length;
  const cells = (side: number) =>
    Array.from({ length: m }, (_, k) => k).filter((k) => {
      const [r, c] = side === LEFT ? [k, 0] : side === RIGHT ? [k, m - 1] : side === TOP ? [0, k] : [m - 1, k];
      return maze[r]![c] === ".";
    });
  return SIDES.map((word, side) => {
    const open = cells(side);
    if (open.length !== 1) throw new Error(`room "${name}" has ${open.length} openings on its ${word} wall, not one`);
    return { side, at: open[0]! };
  });
}

/** Mundane mode: breadth-first search from every doorway across the room's own floor. */
export function mundane(room: Room): Summary {
  const { maze } = room;
  const m = maze.length;
  const doors = doorways(room);
  const all = doors.map(({ side, at }) => {
    const [r, c] = side === LEFT ? [at, 0] : side === RIGHT ? [at, m - 1] : side === TOP ? [0, at] : [m - 1, at];
    const dist = new Int32Array(m * m).fill(-1);
    const queue = [r * m + c];
    dist[queue[0]!] = 0;
    for (let head = 0; head < queue.length; head++) {
      const cell = queue[head]!;
      const y = Math.floor(cell / m);
      const x = cell % m;
      for (let d = 0; d < 4; d++) {
        const Y = y + DR[d]!;
        const X = x + DC[d]!;
        if (Y < 0 || X < 0 || Y >= m || X >= m || maze[Y]![X] !== "." || dist[Y * m + X]! >= 0) continue;
        dist[Y * m + X] = dist[cell]! + 1;
        queue.push(Y * m + X);
      }
    }
    return doors.map(({ side: s, at: a }) => {
      const [y, x] = s === LEFT ? [a, 0] : s === RIGHT ? [a, m - 1] : s === TOP ? [0, a] : [m - 1, a];
      const d = dist[y * m + x]!;
      return d < 0 ? Infinity : d;
    });
  });
  const live = doors.map((_, i) => i).filter((i) => all[i]!.some((d, j) => j !== i && d < Infinity));
  return { size: m, ports: live.map((i) => doors[i]!), dist: live.map((i) => live.map((j) => all[i]![j]!)) };
}

/** Binary heap of node ids keyed by distance, with lazy deletion. */
class Heap {
  private keys: number[] = [];
  private ids: number[] = [];
  get size() {
    return this.ids.length;
  }
  push(key: number, id: number) {
    const { keys, ids } = this;
    let i = ids.length;
    keys.push(key);
    ids.push(id);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (keys[parent]! <= key) break;
      keys[i] = keys[parent]!;
      ids[i] = ids[parent]!;
      i = parent;
    }
    keys[i] = key;
    ids[i] = id;
  }
  pop(): [number, number] {
    const { keys, ids } = this;
    const top: [number, number] = [keys[0]!, ids[0]!];
    const key = keys.pop()!;
    const id = ids.pop()!;
    if (ids.length > 0) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= ids.length) break;
        if (child + 1 < ids.length && keys[child + 1]! < keys[child]!) child++;
        if (keys[child]! >= key) break;
        keys[i] = keys[child]!;
        ids[i] = ids[child]!;
        i = child;
      }
      keys[i] = key;
      ids[i] = id;
    }
    return top;
  }
}

export interface Composition {
  summary: Summary;
  /** Per tile, the mask of sides whose doorways lead somewhere at the level below. */
  tiles: Uint8Array;
  /** Shortest way between each pair of the block's doorways that are joined, `from` < `to`. */
  routes: Route[];
}

/**
 * Recursive mode: a block is a square of tiles, each a block of the level below. Its graph has
 * a node per live doorway of each tile, joined inside a tile by the tile's own distances and
 * across a shared wall, in one step, to the doorway facing it at the same cell. Dijkstra from
 * every doorway on the outer wall gives the block's own distances.
 */
export function compose(template: string[], below: Map<string, Summary>): Composition {
  const n = template.length;
  const kids = template.map((row) => [...row].map((name) => below.get(name)!));
  const size = kids[0]![0]!.size;
  // Node ids: the doorways of tile t start at first[t].
  const first = new Int32Array(n * n + 1);
  const tiles = new Uint8Array(n * n);
  for (let t = 0; t < n * n; t++) {
    const kid = kids[Math.floor(t / n)]![t % n]!;
    first[t + 1] = first[t]! + kid.ports.length;
    for (const port of kid.ports) tiles[t]! |= 1 << port.side;
  }
  const count = first[n * n]!;
  const tileOf = new Int32Array(count);
  const portOf = new Int32Array(count);
  // Across a shared wall: the facing doorway, or -1.
  const facing = new Int32Array(count).fill(-1);
  for (let t = 0; t < n * n; t++) {
    const r = Math.floor(t / n);
    const c = t % n;
    const kid = kids[r]![c]!;
    kid.ports.forEach((port, k) => {
      const id = first[t]! + k;
      tileOf[id] = t;
      portOf[id] = k;
      const R = r + DR[port.side]!;
      const C = c + DC[port.side]!;
      if (R < 0 || C < 0 || R >= n || C >= n) return;
      const other = kids[R]![C]!;
      const j = other.ports.findIndex((p) => p.side === OPPOSITE[port.side] && p.at === port.at);
      if (j >= 0) facing[id] = first[R * n + C]! + j;
    });
  }

  // Doorways on the outer wall of the block.
  const outer: { id: number; port: Port }[] = [];
  for (let id = 0; id < count; id++) {
    const t = tileOf[id]!;
    const r = Math.floor(t / n);
    const c = t % n;
    const { side, at } = kids[r]![c]!.ports[portOf[id]!]!;
    const edge = side === LEFT ? c === 0 : side === RIGHT ? c === n - 1 : side === TOP ? r === 0 : r === n - 1;
    if (edge) outer.push({ id, port: { side, at: (side === LEFT || side === RIGHT ? r : c) * size + at } });
  }

  const dist = new Float64Array(count);
  const searches = outer.map(({ id }) => {
    dist.fill(Infinity);
    const prev = new Int32Array(count).fill(-1);
    const heap = new Heap();
    dist[id] = 0;
    heap.push(0, id);
    while (heap.size > 0) {
      const [d, u] = heap.pop();
      if (d > dist[u]!) continue;
      const t = tileOf[u]!;
      const kid = kids[Math.floor(t / n)]![t % n]!;
      const row = kid.dist[portOf[u]!]!;
      for (let k = 0; k < row.length; k++) {
        const v = first[t]! + k;
        const w = d + row[k]!;
        if (v !== u && w < dist[v]!) {
          dist[v] = w;
          prev[v] = u;
          heap.push(w, v);
        }
      }
      const v = facing[u]!;
      if (v >= 0 && d + 1 < dist[v]!) {
        dist[v] = d + 1;
        prev[v] = u;
        heap.push(d + 1, v);
      }
    }
    return { to: outer.map((o) => dist[o.id]!), prev };
  });

  const live = outer.map((_, i) => i).filter((i) => searches[i]!.to.some((d, j) => j !== i && d < Infinity));
  const table = live.map((i) => live.map((j) => searches[i]!.to[j]!));
  for (const row of table) for (const d of row) if (d < Infinity && !Number.isSafeInteger(d)) throw new Error("a distance exceeds the integers a double holds exactly");

  const routes: Route[] = [];
  for (let a = 0; a < live.length; a++) {
    for (let b = a + 1; b < live.length; b++) {
      const steps = table[a]![b]!;
      if (steps === Infinity) continue;
      const { prev } = searches[live[a]!]!;
      const path: number[] = [];
      for (let v = outer[live[b]!]!.id; v >= 0; v = prev[v]!) path.push(tileOf[v]! * 4 + kids[Math.floor(tileOf[v]! / n)]![tileOf[v]! % n]!.ports[portOf[v]!]!.side);
      routes.push({ from: a, to: b, steps, doors: Int32Array.from(path.reverse()) });
    }
  }

  return { summary: { size: size * n, ports: live.map((i) => outer[i]!.port), dist: table }, tiles, routes };
}

/** Shortest way from the left wall to the right wall of a block, if any. */
export function across({ ports }: Summary, routes: Route[]): Route | undefined {
  let best: Route | undefined;
  for (const route of routes) {
    const sides = [ports[route.from]!.side, ports[route.to]!.side].sort();
    if (sides[0] === LEFT && sides[1] === RIGHT && (!best || route.steps < best.steps)) best = route;
  }
  return best;
}

/**
 * Builds every room as a block one level at a time, from the mundane rooms up to the root
 * after the last expansion. A block only keeps its live doorways and the distances between
 * them, so the size of the workshop never matters, only how many doorways stay live.
 */
export const part1: Solver<Input, Step> = function* ({ rooms }) {
  let below = new Map(rooms.map((room) => [room.name, mundane(room)]));
  let top: Composition | undefined;
  for (let level = 1; level <= LEVELS; level++) {
    const next = new Map<string, Summary>();
    for (const room of rooms) {
      const made = compose(room.template, below);
      next.set(room.name, made.summary);
      yield { kind: "block", level, room: room.name, size: made.summary.size, tiles: made.tiles, names: room.template, ports: made.summary.ports, routes: made.routes };
      if (level === LEVELS && room.name === ROOT) top = made;
    }
    below = next;
  }
  const root = rooms.find((room) => room.name === ROOT)!;
  const best = across(top!.summary, top!.routes);
  if (!best) throw new Error("no way leads from the leftmost column to the rightmost");
  yield { kind: "cross", level: LEVELS, room: ROOT, size: top!.summary.size, tiles: top!.tiles, names: root.template, ports: top!.summary.ports, routes: [best] };
  return best.steps as Answer;
};
