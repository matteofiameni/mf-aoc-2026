import { random, shuffle } from "../../engine/random.ts";
import { DAMAGED, OBSTRUCTION, TRACES, loops, parse } from "./solver.ts";

/** Tiles per side; even, since the loop is drawn over blocks of 2 by 2. */
const SIDE = 32;
/** Share of the tiles turned into obstructions, and of the traces left damaged, as in a real board. */
const OBSTRUCTED = 0.03;
const DAMAGE = 0.67;

/** Runs a generator to its end, discarding what it yields. */
function finish<T>(run: Generator<unknown, T, void>): T {
  let next = run.next();
  while (!next.done) next = run.next();
  return next.value;
}

/**
 * A board with a single loop through every trace. Each block of 2 by 2 tiles starts as a small
 * loop; a random spanning tree over the blocks joins neighbouring loops into one. Shortcuts
 * across a U turn then take two tiles out of the loop as obstructions. Most traces are then
 * damaged, and damaged tiles are restored where a second loop would fit, until the loop is unique.
 */
export function sample(): string {
  const next = random(9);
  const blocks = SIDE / 2;
  const cells = SIDE * SIDE;
  // Wires as sets of side bits per tile: north 1, east 2, south 4, west 8.
  const sides = new Int32Array(cells);
  const link = (a: number, b: number, on: boolean) => {
    const [side, back] = b === a + 1 ? [2, 8] : b === a - 1 ? [8, 2] : b > a ? [4, 1] : [1, 4];
    sides[a] = on ? sides[a]! | side : sides[a]! & ~side;
    sides[b] = on ? sides[b]! | back : sides[b]! & ~back;
  };
  const at = (row: number, column: number) => row * SIDE + column;

  for (let i = 0; i < blocks; i++) {
    for (let j = 0; j < blocks; j++) {
      const [a, b, c, d] = [at(2 * i, 2 * j), at(2 * i, 2 * j + 1), at(2 * i + 1, 2 * j + 1), at(2 * i + 1, 2 * j)];
      link(a, b, true);
      link(b, c, true);
      link(c, d, true);
      link(d, a, true);
    }
  }
  // Random spanning tree over the blocks, by a randomised depth-first walk.
  const seen = new Uint8Array(blocks * blocks);
  const stack = [0];
  seen[0] = 1;
  while (stack.length > 0) {
    const block = stack.at(-1)!;
    const [i, j] = [Math.floor(block / blocks), block % blocks];
    const options = shuffle(
      [
        [i - 1, j],
        [i + 1, j],
        [i, j - 1],
        [i, j + 1],
      ].filter(([y, x]) => y! >= 0 && x! >= 0 && y! < blocks && x! < blocks && !seen[y! * blocks + x!]),
      next,
    );
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const [y, x] = options[0]!;
    seen[y! * blocks + x!] = 1;
    stack.push(y! * blocks + x!);
    // Joining two blocks swaps their facing wires for two wires across the gap.
    if (y === i) {
      const [left, right] = x! > j ? [j, x!] : [x!, j];
      const [p, q] = [at(2 * i, 2 * left + 1), at(2 * i + 1, 2 * left + 1)];
      const [r, s] = [at(2 * i, 2 * right), at(2 * i + 1, 2 * right)];
      link(p, q, false);
      link(r, s, false);
      link(p, r, true);
      link(q, s, true);
    } else {
      const [top, bottom] = y! > i ? [i, y!] : [y!, i];
      const [p, q] = [at(2 * top + 1, 2 * j), at(2 * top + 1, 2 * j + 1)];
      const [r, s] = [at(2 * bottom, 2 * j), at(2 * bottom, 2 * j + 1)];
      link(p, q, false);
      link(r, s, false);
      link(p, r, true);
      link(q, s, true);
    }
  }

  // Shortcuts: where the loop runs a → x → y → b around a square of 2 by 2, wire a to b instead.
  const blocked = new Uint8Array(cells);
  const wired = (a: number, b: number) => {
    const side = b === a + 1 ? 2 : b === a - 1 ? 8 : b > a ? 4 : 1;
    return (sides[a]! & side) !== 0;
  };
  for (let tries = 0, cut = 0; cut < (OBSTRUCTED * cells) / 2 && tries < 50 * cells; tries++) {
    const row = Math.floor(next() * (SIDE - 1));
    const column = Math.floor(next() * (SIDE - 1));
    const square = [at(row, column), at(row, column + 1), at(row + 1, column + 1), at(row + 1, column)];
    const turn = Math.floor(next() * 4);
    const [a, x, y, b] = [0, 1, 2, 3].map((k) => square[(k + turn) % 4]!) as [number, number, number, number];
    if ([a, x, y, b].some((cell) => blocked[cell]) || !wired(a, x) || !wired(x, y) || !wired(y, b) || wired(b, a)) continue;
    link(a, x, false);
    link(x, y, false);
    link(y, b, false);
    link(a, b, true);
    blocked[x] = blocked[y] = 1;
    cut++;
  }

  const tileOf = (cell: number) => (blocked[cell] ? OBSTRUCTION : TRACES.find((trace) => trace.sides === sides[cell])!.tile);
  const tiles = Array.from({ length: cells }, (_, cell) => (blocked[cell] || next() >= DAMAGE ? tileOf(cell) : DAMAGED));
  const board = () => Array.from({ length: SIDE }, (_, row) => tiles.slice(row * SIDE, (row + 1) * SIDE).join("")).join("\n");

  // Restore a tile where another loop differs from the drawn one, until no other loop fits.
  for (;;) {
    const found = finish(loops(parse(board()), 2));
    const other = found.find((loop) => loop.some((trace, cell) => trace >= 0 && TRACES[trace]!.tile !== tileOf(cell)));
    if (!other) break;
    const differ = other.flatMap((trace, cell) => (trace >= 0 && TRACES[trace]!.tile !== tileOf(cell) ? [cell] : []));
    // Two tiles at a time: each check is a whole search.
    for (const cell of shuffle(differ, next).slice(0, 2)) tiles[cell] = tileOf(cell);
  }
  return board();
}
