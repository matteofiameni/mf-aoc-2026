import { random, shuffle } from "../../engine/random.ts";
import { CRYSTAL, PATH, ROBOT, SHELTER } from "./solver.ts";

/** Regions as a real input lays them out: how many areas side by side, and the cells of each across and down. */
const REGIONS = [
  { areas: 4, across: 4, down: 4 },
  { areas: 12, across: 3, down: 3 },
  { areas: 5, across: 4, down: 4 },
  { areas: 3, across: 8, down: 8 },
  { areas: 2, across: 24, down: 24 },
];

/**
 * Regions of areas side by side, each a perfect maze carved by a randomised depth-first walk,
 * with its robot in the top left cell and its shelter in the bottom right. Maze cells sit on
 * odd rows and columns; the walls between areas are whole columns of crystal.
 */
export function sample(): string {
  const next = random(10);
  return REGIONS.map(({ areas, across, down }) => {
    const width = 1 + areas * 2 * across;
    const height = 1 + 2 * down;
    const grid = Array.from({ length: height }, () => Array<string>(width).fill(CRYSTAL));
    for (let area = 0; area < areas; area++) {
      const left = 1 + area * 2 * across;
      const seen = new Uint8Array(across * down);
      const stack = [0];
      seen[0] = 1;
      grid[1]![left] = PATH;
      while (stack.length > 0) {
        const cell = stack.at(-1)!;
        const [y, x] = [Math.floor(cell / across), cell % across];
        const options = shuffle(
          [
            [y - 1, x],
            [y + 1, x],
            [y, x - 1],
            [y, x + 1],
          ].filter(([v, u]) => v! >= 0 && u! >= 0 && v! < down && u! < across && !seen[v! * across + u!]),
          next,
        );
        if (options.length === 0) {
          stack.pop();
          continue;
        }
        const [v, u] = options[0]!;
        seen[v! * across + u!] = 1;
        stack.push(v! * across + u!);
        // The cell and the wall between it and the one it came from.
        grid[1 + 2 * v!]![left + 2 * u!] = PATH;
        grid[1 + y + v!]![left + x + u!] = PATH;
      }
      grid[1]![left] = ROBOT;
      grid[height - 2]![left + 2 * (across - 1)] = SHELTER;
    }
    return grid.map((row) => row.join("")).join("\n");
  }).join("\n\n");
}
