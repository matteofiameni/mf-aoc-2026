import type { Solver } from "../../engine/types.ts";

export type Step =
  | { type: "store"; id: number }
  | { type: "select"; ids: number[] };

export function parse(raw: string): number[] {
  return raw.trim().split(/\s+/).map((token) => {
    if (!/^\d+$/.test(token)) throw new Error(`"${token}" is not a container ID`);
    return Number(token);
  });
}

type Entry = [id: number, count: number];

function selectThree(compare: (a: Entry, b: Entry) => number): Solver<number[], Step> {
  return function* (ids) {
    const counts = new Map<number, number>();
    for (const id of ids) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
      yield { type: "store", id };
    }

    const ranked = [...counts].sort(compare);
    if (ranked.length < 3) throw new Error("At least three different IDs are needed");
    if (ranked[3]?.[1] === ranked[2]![1]) throw new Error("Third place is tied");

    const selected = ranked.slice(0, 3).map(([id]) => id);
    yield { type: "select", ids: selected };
    return selected.reduce((product, id) => product * id, 1);
  };
}

/** Most common IDs first. */
export const part1 = selectThree((a, b) => b[1] - a[1]);

/** Least common IDs first. */
export const part2 = selectThree((a, b) => a[1] - b[1]);
