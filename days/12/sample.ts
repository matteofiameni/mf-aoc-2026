import { random, shuffle } from "../../engine/random.ts";
import { BOTTOM, LEFT, RIGHT, ROOT, TOP } from "./solver.ts";

/** Side of a room and of a template, as in a real input, and room types per way of joining the doorways. */
const SIZE = 19;
const KINDS = 3;
/** Ways of joining the doorways, as masks of sides: none, every pair, every three, all four. */
const PATTERNS = [0, 0b0011, 0b0101, 0b1001, 0b0110, 0b1010, 0b1100, 0b0111, 0b1011, 0b1101, 0b1110, 0b1111];
const NAMES = "ABCDEFGHJKLMNPQRSUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
/** Longest way between two doorways: in cells of a mundane map, and in tiles of a template. */
const STEPS = 40;
const TILES = 34;
/** Chance that a dead end of a template is walled off rather than looped back. */
const WALL = 0.72;

const DR = [0, 0, -1, 1];
const DC = [-1, 1, 0, 0];

/** Uniform spanning tree of a w × w grid (Wilson's algorithm), as neighbour sets. */
function spanningTree(w: number, next: () => number): Set<number>[] {
  const adj = Array.from({ length: w * w }, () => new Set<number>());
  const inTree = new Uint8Array(w * w);
  const step = new Int32Array(w * w);
  inTree[Math.floor(next() * w * w)] = 1;
  for (let start = 0; start < w * w; start++) {
    if (inTree[start]) continue;
    // Loop-erased random walk: the last exit from each cell wins.
    for (let u = start; !inTree[u]; ) {
      const r = Math.floor(u / w);
      const c = u % w;
      let d: number;
      do d = Math.floor(next() * 4);
      while (r + DR[d]! < 0 || r + DR[d]! >= w || c + DC[d]! < 0 || c + DC[d]! >= w);
      step[u] = (r + DR[d]!) * w + c + DC[d]!;
      u = step[u]!;
    }
    for (let u = start; !inTree[u]; u = step[u]!) {
      inTree[u] = 1;
      adj[u]!.add(step[u]!);
      adj[step[u]!]!.add(u);
    }
  }
  return adj;
}

/** Fewest edges from `from` to every node. */
function hops(adj: Set<number>[], from: number): Int32Array {
  const dist = new Int32Array(adj.length).fill(-1);
  const queue = [from];
  dist[from] = 0;
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head]!;
    for (const v of adj[u]!) {
      if (dist[v]! >= 0) continue;
      dist[v] = dist[u]! + 1;
      queue.push(v);
    }
  }
  return dist;
}

/** Index along each side of the middle of a w × w grid, for the doorways: left, right, top, bottom. */
const middles = (w: number) => {
  const h = (w - 1) / 2;
  return [h * w, h * w + w - 1, h, (w - 1) * w + h];
};

/**
 * A mundane map whose doorways in `mask` are joined and the others lead only to dead ends: a
 * maze on the odd cells, a spanning tree cut just above each doorway left out.
 */
function maze(mask: number, next: () => number): string[] {
  const w = (SIZE - 1) / 2;
  const ends = middles(w);
  for (;;) {
    const adj = spanningTree(w, next);
    const joined = ends.filter((_, side) => mask & (1 << side));
    const root = joined[0] ?? Math.floor((w * w) / 2);
    // Parents towards the root.
    const parent = new Int32Array(w * w).fill(-1);
    const order = [root];
    const seen = new Uint8Array(w * w);
    seen[root] = 1;
    for (let head = 0; head < order.length; head++) {
      for (const v of adj[order[head]!]!) {
        if (seen[v]) continue;
        seen[v] = 1;
        parent[v] = order[head]!;
        order.push(v);
      }
    }
    const under = (u: number, target: number) => {
      for (let v = target; v >= 0; v = parent[v]!) if (v === u) return true;
      return false;
    };
    let fine = true;
    for (const [side, cell] of ends.entries()) {
      if (mask & (1 << side)) continue;
      if (cell === root || joined.some((other) => under(cell, other))) fine = false;
      else {
        adj[cell]!.delete(parent[cell]!);
        adj[parent[cell]!]!.delete(cell);
      }
    }
    // Two steps per edge, one through each doorway.
    if (!fine || joined.some((a) => joined.some((b) => 2 * hops(adj, a)[b]! + 2 > STEPS))) continue;

    const rows = Array.from({ length: SIZE }, () => Array<string>(SIZE).fill("#"));
    for (let u = 0; u < w * w; u++) {
      const [r, c] = [2 * Math.floor(u / w) + 1, 2 * (u % w) + 1];
      rows[r]![c] = ".";
      for (const v of adj[u]!) rows[r + Math.floor(v / w) - Math.floor(u / w)]![c + (v % w) - (u % w)] = ".";
    }
    const h = (SIZE - 1) / 2;
    rows[h]![0] = rows[h]![SIZE - 1] = rows[0]![h] = rows[SIZE - 1]![h] = ".";
    return rows.map((row) => row.join(""));
  }
}

/**
 * A template whose tiles join the middle doorways in `mask` and no others. Tiles are corridors:
 * a spanning tree of the square, whose dead ends are walled off or looped back to a neighbour
 * until every tile joins none, two, three or four sides, the ways a room can join its own.
 * Only the middle tile of a side in `mask` opens outwards.
 */
function layout(mask: number, next: () => number): number[] {
  const w = SIZE;
  const ends = middles(w);
  const outward = new Uint8Array(w * w);
  ends.forEach((tile, side) => {
    if (mask & (1 << side)) outward[tile] = 1 << side;
  });
  const terminals = ends.filter((_, side) => mask & (1 << side));
  for (;;) {
    const adj = spanningTree(w, next);
    const degree = (u: number) => adj[u]!.size + (outward[u] ? 1 : 0);
    const leaves = shuffle(
      [...adj.keys()].filter((u) => degree(u) === 1 && !outward[u]),
      next,
    );
    while (leaves.length > 0) {
      const u = leaves.splice(Math.floor(next() * leaves.length), 1)[0]!;
      if (degree(u) !== 1 || outward[u]) continue;
      const [only] = adj[u]!;
      const r = Math.floor(u / w);
      const c = u % w;
      const loops = [0, 1, 2, 3]
        .filter((d) => r + DR[d]! >= 0 && r + DR[d]! < w && c + DC[d]! >= 0 && c + DC[d]! < w)
        .map((d) => (r + DR[d]!) * w + c + DC[d]!)
        .filter((v) => v !== only && degree(v) > 0);
      if (next() < WALL || loops.length === 0) {
        adj[u]!.delete(only!);
        adj[only!]!.delete(u);
        if (degree(only!) === 1 && !outward[only!]) leaves.push(only!);
      } else {
        const v = loops[Math.floor(next() * loops.length)]!;
        adj[u]!.add(v);
        adj[v]!.add(u);
      }
    }
    if (terminals.some((a) => terminals.some((b) => hops(adj, a)[b]! > TILES))) continue;
    return adj.map((set, u) => {
      let sides = outward[u]!;
      for (const v of set) sides |= 1 << (v === u - 1 ? LEFT : v === u + 1 ? RIGHT : v < u ? TOP : BOTTOM);
      return sides;
    });
  }
}

/**
 * A schematic shaped like a real input: 36 rooms of 19 × 19, three for each of the twelve ways a
 * room can join its doorways. A room's template is a maze of tiles that joins the middle doorways
 * of its outer walls the same way the room's own map joins its doorways, so a block of any level
 * keeps the doorways of its room and the search stays small. Room T joins its left and right.
 */
export function sample(): string {
  const next = random(12);
  const names = shuffle([...NAMES].filter((name) => name !== ROOT), next).slice(0, PATTERNS.length * KINDS - 1);
  const across = PATTERNS.filter((mask) => (mask & 0b0011) === 0b0011);
  const rootPattern = across[Math.floor(next() * across.length)]!;
  const byPattern = new Map<number, string[]>(PATTERNS.map((mask) => [mask, []]));
  byPattern.get(rootPattern)!.push(ROOT);
  for (const mask of PATTERNS) while (byPattern.get(mask)!.length < KINDS) byPattern.get(mask)!.push(names.pop()!);
  const rooms = shuffle([...byPattern].flatMap(([mask, list]) => list.map((name) => ({ name, mask }))), next);
  return rooms
    .map(({ name, mask }) => {
      const tiles = layout(mask, next);
      const template = Array.from({ length: SIZE }, (_, r) =>
        Array.from({ length: SIZE }, (_, c) => {
          const kinds = byPattern.get(tiles[r * SIZE + c]!)!;
          return kinds[Math.floor(next() * kinds.length)]!;
        }).join(""),
      );
      return [`Room "${name}":`, "", ...template, "", ...maze(mask, next)].join("\n");
    })
    .join("\n\n\n");
}
