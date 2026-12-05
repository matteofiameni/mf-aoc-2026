import type { Reporter, Row } from "../../engine/types.ts";
import { ramp, shadeOf } from "./color.ts";
import { PRESSES, type Step } from "./solver.ts";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "es"}`;

export const reporter: Reporter<Step> = (steps, part) => {
  const labels = steps[0]?.labels ?? [];
  let byButton = labels.map(() => 0);
  let byPresses = ramp.map(() => 0);
  let applied = 0;

  return (target) => {
    if (target < applied) {
      byButton = labels.map(() => 0);
      byPresses = ramp.map(() => 0);
      applied = 0;
    }
    for (; applied < target; applied++) {
      const { button, presses } = steps[applied]!;
      byButton[button]!++;
      byPresses[shadeOf(presses)]!++;
    }

    const latest = steps[target - 1];
    const done = target === steps.length && steps.length > 0;
    const total = latest?.total ?? 0n;

    let rows: Row[];
    if (part === 0) {
      const scale = Math.max(1, ...byButton);
      rows = labels.map((label, i) => ({
        label,
        value: byButton[i]!,
        share: byButton[i]! / scale,
        color: "#c9822e",
        selected: !done && latest?.button === i,
      }));
    } else {
      const scale = Math.max(1, ...byPresses);
      rows = ramp.map((paint, i) => ({
        label: i === ramp.length - 1 ? `${i + 1} presses or more` : plural(i + 1, "press"),
        value: byPresses[i]!,
        share: byPresses[i]! / scale,
        color: paint,
        selected: !done && latest !== undefined && shadeOf(latest.presses) === i,
      }));
    }

    return {
      progress: { label: "Numbers reached", value: `${target} / ${steps.length}` },
      phase: done
        ? `Every reachable number found, ${part === 0 ? `within ${plural(PRESSES, "press")}` : "within four digits"}`
        : latest
          ? `${part === 0 ? `Press ${latest.presses} of ${PRESSES}` : `Round ${latest.presses}`}: ${latest.value}`
          : "The screen shows 0",
      detail: latest
        ? `${latest.from} becomes ${latest.value} with ${labels[latest.button]}; the sum is ${total}`
        : "0 counts as reached, with no button pressed",
      heading: part === 0 ? "New numbers by the last button pressed" : "Numbers by the fewest presses",
      rows,
    };
  };
};
