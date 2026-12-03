import { random } from "../../engine/random.ts";

const SIZE = 48;

/** A wild forest with a few planted rows: scattered trees plus squares at random tilts. */
export function sample(): string {
  const next = random(3);
  const pick = (limit: number) => Math.floor(next() * limit);
  const map = Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => (next() < 0.06 ? "#" : ".")));
  for (let planted = 0; planted < 24; planted++) {
    const side = 3 + pick(12);
    // About a third of the squares follow the grid, as part 1 can only see those.
    const dr = next() < 0.35 ? 0 : pick(side);
    const dc = side - dr;
    const row = pick(SIZE);
    const col = pick(SIZE);
    const corners = [
      [row, col],
      [row + dr, col + dc],
      [row + dr + dc, col + dc - dr],
      [row + dc, col - dr],
    ];
    if (corners.every(([r, c]) => r! >= 0 && r! < SIZE && c! >= 0 && c! < SIZE)) {
      for (const [r, c] of corners) map[r!]![c!] = "#";
    }
  }
  return map.map((line) => line.join("")).join("\n");
}
