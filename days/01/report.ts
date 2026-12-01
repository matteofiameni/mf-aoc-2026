import type { Reporter } from "../../engine/types.ts";
import { colorOf } from "./color.ts";
import type { Step } from "./solver.ts";

const ROWS = 8;

export const reporter: Reporter<Step> = (steps, part) => {
  const total = steps.filter((step) => step.type === "store").length;
  const direction = part === 0 ? -1 : 1;
  let counts = new Map<number, number>();
  let applied = 0;

  return (target) => {
    if (target < applied) {
      counts = new Map();
      applied = 0;
    }
    for (; applied < target; applied++) {
      const step = steps[applied]!;
      if (step.type === "store") counts.set(step.id, (counts.get(step.id) ?? 0) + 1);
    }

    const latest = steps[target - 1];
    const selected = latest?.type === "select" ? latest.ids : [];
    const ranking = [...counts].sort((a, b) => direction * (a[1] - b[1])).slice(0, ROWS);
    const scale = Math.max(1, ...ranking.map(([, count]) => count));
    const read = Math.min(target, total);

    return {
      progress: { label: "Containers", value: `${read} / ${total}` },
      phase: selected.length ? "Multiplying the selected IDs" : `Reading container ${read} of ${total}`,
      detail: selected.length
        ? `${selected.join(" × ")} = ${selected.reduce((a, b) => a * b, 1)}`
        : latest?.type === "store"
          ? `ID ${latest.id} goes on its stack, now ${counts.get(latest.id)} high`
          : "Waiting for the first container",
      heading: part === 0 ? "Most common IDs so far" : "Least common IDs so far",
      rows: ranking.map(([id, count]) => ({
        label: String(id),
        value: count,
        share: count / scale,
        color: colorOf(id),
        selected: selected.includes(id),
      })),
    };
  };
};
