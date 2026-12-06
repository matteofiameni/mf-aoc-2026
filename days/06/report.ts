import type { Reporter, Row } from "../../engine/types.ts";
import { fit, miss, waves } from "./color.ts";
import { ANCHORS, TARGET, type Step } from "./solver.ts";

export const SYMMETRIES = [
  "As read",
  "Quarter turn",
  "Half turn",
  "Three-quarter turn",
  "Mirrored",
  "Mirrored, quarter turn",
  "Mirrored, half turn",
  "Mirrored, three-quarter turn",
];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const reporter: Reporter<Step> = (steps, part) => {
  const first = steps[0];
  const side = first?.side ?? 0;
  const corners = first?.type === "reach" ? first.corners : [];
  const lights = side * side;
  // The corners whose waves this part runs, in the order they run.
  const order = [...new Set(steps.flatMap((step) => (step.type === "reach" ? [step.corner] : [])))];
  const middle = part === 0 ? middleOf(steps) : undefined;

  let reached = corners.map(() => 0);
  let applied = 0;

  return (target) => {
    if (target < applied) {
      reached = corners.map(() => 0);
      applied = 0;
    }
    for (; applied < target; applied++) {
      const step = steps[applied]!;
      if (step.type === "reach") reached[step.corner]! += step.lights.length;
    }

    const latest = steps[target - 1];
    const done = target === steps.length && steps.length > 0;
    const tried = steps.slice(0, target).filter((step) => step.type === "orient");

    const rows: Row[] = order.map((corner) => ({
      label: `Wave from corner ${corners[corner]}`,
      value: `${reached[corner]} / ${lights}`,
      share: lights > 0 ? reached[corner]! / lights : 0,
      color: waves[corner]!,
      selected: !done && latest?.type === "reach" && latest.corner === corner,
    }));
    if (part === 1) {
      for (const step of tried) {
        const fits = step.fits.filter(Boolean).length;
        rows.push({
          label: SYMMETRIES[step.symmetry]!,
          value: `${fits} / ${ANCHORS.length} anchors`,
          share: fits / ANCHORS.length,
          color: fits === ANCHORS.length ? fit : miss,
          selected: step === latest,
        });
      }
    }

    let phase: string;
    let detail: string;
    if (!latest) {
      phase = `${plural(lights, "light")} in a grid of ${side} by ${side}`;
      detail = `The corners are the lights with two wires: ${corners.join(", ")}`;
    } else if (latest.type === "reach") {
      phase = `Wave from corner ${corners[latest.corner]}: ${plural(latest.distance, "wire")}`;
      const [light] = latest.lights;
      detail =
        latest.lights.length === 1
          ? `Light ${light} is ${plural(latest.distance, "wire")} from corner ${corners[latest.corner]}`
          : `${latest.lights.length} lights are ${plural(latest.distance, "wire")} from corner ${corners[latest.corner]}, light ${light} among them`;
    } else {
      const fits = latest.fits.filter(Boolean).length;
      phase = `${SYMMETRIES[latest.symmetry]}: ${fits} of ${ANCHORS.length} anchors`;
      detail = `Light ${ANCHORS[0]!.light} moved to ${ANCHORS[0]!.x},${ANCHORS[0]!.y}; light ${TARGET} lands on ${latest.target.join(",")}`;
    }
    if (done && part === 0 && middle !== undefined) {
      phase = `Light ${middle} is ${plural(side - 1, "wire")} from every corner`;
    }
    if (done && part === 1 && latest?.type === "orient") {
      phase = `Every anchor fits: light ${TARGET} is at ${latest.target.join(",")}`;
    }

    return {
      progress: { label: part === 0 ? "Fronts" : "Fronts and orientations", value: `${target} / ${steps.length}` },
      phase,
      detail,
      heading: part === 0 ? "Lights reached by each wave" : "Lights placed, then orientations tried",
      rows,
    };
  };
};

/** The light that every wave reaches n − 1 wires from its corner. */
export function middleOf(steps: Step[]): number | undefined {
  const halfway = new Map<number, number>();
  for (const step of steps) {
    if (step.type !== "reach" || step.distance !== step.side - 1) continue;
    for (const light of step.lights) halfway.set(light, (halfway.get(light) ?? 0) + 1);
  }
  return [...halfway].find(([, count]) => count === 4)?.[0];
}
