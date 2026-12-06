import { random, shuffle } from "../../engine/random.ts";
import { ANCHORS, TARGET, apply } from "./solver.ts";

/** Lights per side, as in a real manual: 1681 lights, IDs 1 to 1680 and 2026. */
const SIDE = 41;

/**
 * A grid in a random orientation: lights 1, 2 and 3 sit where one of the eight symmetries,
 * moved, puts them on their anchors; every other ID takes a random place. Each wire is
 * written once, on the line of one of its two lights, and lines come in a random order.
 */
export function sample(): string {
  const next = random(6);
  const pick = (count: number) => Math.floor(next() * count);

  // The symmetry that undoes the one the solver will find.
  const symmetry = pick(8);
  const undo = [0, 1, 2, 3, 4, 5, 6, 7].find((other) => {
    const [x, y] = apply(other, apply(symmetry, [1, 2]));
    return x === 1 && y === 2;
  })!;
  const shifts = ANCHORS.map(({ x, y }) => apply(undo, [x - ANCHORS[0]!.x, y - ANCHORS[0]!.y]));
  const inside = (value: number) => value >= 0 && value < SIDE;
  const starts: [number, number][] = [];
  for (let row = 0; row < SIDE; row++) {
    for (let column = 0; column < SIDE; column++) {
      if (shifts.every(([dr, dc]) => inside(row + dr) && inside(column + dc))) starts.push([row, column]);
    }
  }
  const [row, column] = starts[pick(starts.length)]!;

  const ids = [...Array.from({ length: SIDE * SIDE - 1 }, (_, i) => i + 1), TARGET];
  const anchored = new Map(ANCHORS.map(({ light }, i) => [(row + shifts[i]![0]) * SIDE + column + shifts[i]![1], light]));
  const others = shuffle(ids.filter((id) => !ANCHORS.some(({ light }) => light === id)), next);
  const cells = Array.from({ length: SIDE * SIDE }, (_, cell) => anchored.get(cell) ?? others.pop()!);

  const lines = new Map<number, number[]>();
  const write = (a: number, b: number) => {
    const [owner, other] = next() < 0.5 ? [a, b] : [b, a];
    const list = lines.get(owner);
    if (list) list.push(other);
    else lines.set(owner, [other]);
  };
  for (let cell = 0; cell < cells.length; cell++) {
    if (cell % SIDE < SIDE - 1) write(cells[cell]!, cells[cell + 1]!);
    if (cell + SIDE < cells.length) write(cells[cell]!, cells[cell + SIDE]!);
  }
  return shuffle([...lines], next)
    .map(([light, list]) => `${light}-${shuffle(list, next).join(",")}`)
    .join("\n");
}
