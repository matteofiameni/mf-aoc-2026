import type { Reporter } from "../../engine/types.ts";
import { palette } from "./color.ts";
import type { Step } from "./solver.ts";

export const reporter: Reporter<Step> = (steps, part) => {
  // Part 2 rearranges the program: what matters is how many instructions of each color are left.
  const program = palette.map(() => 0);
  for (const step of steps) program[step.to]!++;
  let totals = palette.map(() => 0);
  let used = palette.map(() => 0);
  let walked = 0;
  let applied = 0;

  return (target) => {
    if (target < applied) {
      totals = palette.map(() => 0);
      used = palette.map(() => 0);
      walked = 0;
      applied = 0;
    }
    for (; applied < target; applied++) {
      const step = steps[applied]!;
      totals[step.to]! += step.distance;
      used[step.to]!++;
      walked += step.distance;
    }

    const latest = steps[target - 1];
    const done = target === steps.length && steps.length > 0;
    const scale = Math.max(1, ...totals);
    const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);

    return {
      progress: { label: "Instructions", value: `${target} / ${steps.length}` },
      phase: done
        ? "Program finished"
        : latest
          ? `Instruction ${target} of ${steps.length}: next ${palette[latest.to]!.name} waypoint`
          : "Waiting on the red waypoint",
      detail: latest
        ? `${capital(palette[latest.from]!.name)} to ${palette[latest.to]!.name}: ${latest.distance} ${latest.distance === 1 ? "step" : "steps"}, ${walked} in total`
        : "The robot starts on a red waypoint",
      heading: part === 0 ? "Steps walked towards each color" : "Instructions left per color",
      rows: palette.map(({ name, paint }, color) => ({
        label: name,
        value: part === 0 ? totals[color]! : program[color]! - used[color]!,
        share: part === 0 ? totals[color]! / scale : (program[color]! - used[color]!) / Math.max(1, program[color]!),
        color: paint,
        selected: !done && latest?.to === color,
      })),
    };
  };
};
