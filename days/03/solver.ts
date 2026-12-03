import type { Solver } from "../../engine/types.ts";

/** A map of trees: `trees` lists their positions row by row, `planted` answers in constant time. */
export type Forest = { rows: number; cols: number; trees: { row: number; col: number }[]; planted: Uint8Array };

/** A square by one corner and the edge leaving it; the other two corners lie a quarter turn clockwise. */
export type Square = { row: number; col: number; dr: number; dc: number };

/** One step per tree: the squares whose canonical edge starts there. */
export type Step = { type: "corner"; row: number; col: number; squares: Square[] };

export function parse(raw: string): Forest {
  const lines = raw.split(/\r?\n/).filter((line) => line.length > 0);
  const cols = lines[0]?.length ?? 0;
  const planted = new Uint8Array(lines.length * cols);
  const trees: Forest["trees"] = [];
  lines.forEach((line, row) => {
    if (line.length !== cols) throw new Error(`row ${row + 1} has ${line.length} cells instead of ${cols}`);
    [...line].forEach((char, col) => {
      if (char !== "#" && char !== ".") throw new Error(`"${char}" is neither a tree nor ground`);
      if (char === "#") {
        planted[row * cols + col] = 1;
        trees.push({ row, col });
      }
    });
  });
  return { rows: lines.length, cols, trees, planted };
}

/** Corners of a square, clockwise from the one that owns it. */
export function corners({ row, col, dr, dc }: Square): [number, number][] {
  return [
    [row, col],
    [row + dr, col + dc],
    [row + dr + dc, col + dc - dr],
    [row + dc, col - dr],
  ];
}

const tree = ({ rows, cols, planted }: Forest, row: number, col: number) =>
  row >= 0 && row < rows && col >= 0 && col < cols && planted[row * cols + col] === 1;

/**
 * Every square has exactly one edge pointing right and not upwards (dc > 0, dr ≥ 0) whose
 * square lies on its clockwise side. Each tree tries the trees in that direction as the far
 * end of such an edge and checks the two remaining corners, so every square is counted once.
 * Grid-aligned squares are the edges with dr = 0.
 */
function search(rotated: boolean): Solver<Forest, Step> {
  return function* (forest) {
    const { trees } = forest;
    let total = 0;
    let first = 0;
    for (const [index, { row, col }] of trees.entries()) {
      if (trees[first]!.row < row) first = index;
      const squares: Square[] = [];
      for (let other = rotated ? first : index + 1; other < trees.length; other++) {
        const far = trees[other]!;
        if (!rotated && far.row > row) break;
        const dr = far.row - row;
        const dc = far.col - col;
        if (dc <= 0) continue;
        if (tree(forest, row + dc, col - dr) && tree(forest, far.row + dc, far.col - dr)) {
          squares.push({ row, col, dr, dc });
        }
      }
      total += squares.length;
      yield { type: "corner", row, col, squares };
    }
    return total;
  };
}

export const part1 = search(false);
export const part2 = search(true);
