import type { Solver } from "../../engine/types.ts";

/** Colors of the waypoints, in the order they repeat along the track. */
export const COLORS = "roygbv";

export type Step = { type: "move"; from: number; to: number; distance: number };

/** A program is a sequence of color indexes; whitespace between instructions is ignored. */
export function parse(raw: string): number[] {
  return [...raw.replace(/\s+/g, "")].map((char) => {
    const color = COLORS.indexOf(char);
    if (color < 0) throw new Error(`"${char}" is not a waypoint color`);
    return color;
  });
}

/** Steps from a waypoint to the next one of the given color: always between 1 and 6. */
export function distance(from: number, to: number): number {
  return ((to - from - 1 + 2 * COLORS.length) % COLORS.length) + 1;
}

/** The robot starts on red and walks to the next waypoint of each color in turn. */
export const part1: Solver<number[], Step> = function* (program) {
  let at = 0;
  let total = 0;
  for (const to of program) {
    const steps = distance(at, to);
    yield { type: "move", from: at, to, distance: steps };
    total += steps;
    at = to;
  }
  return total;
};

/**
 * The program is rearranged so that every move is as long as possible: from color c the
 * best instruction is c itself (6 steps), then c − 1 (5 steps), and so on. Only the count
 * of each color matters, so the greedy choice costs at most six checks per instruction.
 */
export const part2: Solver<number[], Step> = function* (program) {
  const left = new Array<number>(COLORS.length).fill(0);
  for (const color of program) left[color]!++;
  let at = 0;
  let total = 0;
  for (let moves = program.length; moves > 0; moves--) {
    let to = at;
    while (left[to] === 0) to = (to - 1 + COLORS.length) % COLORS.length;
    left[to]!--;
    const steps = distance(at, to);
    yield { type: "move", from: at, to, distance: steps };
    total += steps;
    at = to;
  }
  return total;
};
