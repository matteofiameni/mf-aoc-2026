import type { Reporter } from "../../engine/types.ts";
import { sizeOf, sizes } from "./size.ts";
import type { Step } from "./solver.ts";

export const reporter: Reporter<Step> = (steps) => {
  let counts = sizes.map(() => 0);
  let found = 0;
  let applied = 0;

  return (target) => {
    if (target < applied) {
      counts = sizes.map(() => 0);
      found = 0;
      applied = 0;
    }
    for (; applied < target; applied++) {
      for (const { dr, dc } of steps[applied]!.squares) counts[sizeOf(dr, dc)]!++;
      found += steps[applied]!.squares.length;
    }

    const latest = steps[target - 1];
    const done = target === steps.length && steps.length > 0;
    const newest = latest?.squares.at(-1);
    const scale = Math.max(1, ...counts);
    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

    return {
      progress: { label: "Trees", value: `${target} / ${steps.length}` },
      phase: done
        ? "Every tree checked"
        : latest
          ? `Tree ${target} of ${steps.length}: row ${latest.row + 1}, column ${latest.col + 1}`
          : "Waiting on the first tree",
      detail: latest
        ? `${plural(latest.squares.length, "square")} start here, ${found} in total`
        : "No square found yet",
      heading: "Squares found by size",
      rows: sizes.map(({ name, paint }, size) => ({
        label: name,
        value: counts[size]!,
        share: counts[size]! / scale,
        color: paint,
        selected: !done && newest !== undefined && sizeOf(newest.dr, newest.dc) === size,
      })),
    };
  };
};
