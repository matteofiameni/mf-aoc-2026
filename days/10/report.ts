import type { Reporter, Row } from "../../engine/types.ts";
import { paintOf } from "./color.ts";
import { createFloor } from "./floor.ts";
import type { Step } from "./solver.ts";

const WORDS = ["up", "down", "left", "right"];

const count = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, word: string, many = `${word}s`) => `${count(n)} ${n === 1 ? word : many}`;

export const reporter: Reporter<Step> = (steps, part) => {
  // Two floors, before and after the latest step, so a report can tell which robots it moved.
  const before = createFloor(steps);
  const after = createFloor(steps);
  const { regions } = after;
  const totals = regions.map(() => 0);
  for (const step of steps) if (step.kind === "move" || step.kind === "broadcast") totals[step.region]!++;
  const instructions = totals.reduce((sum, n) => sum + n, 0);
  const robots = regions.reduce((sum, region) => sum + region.starts.length, 0);

  return (target) => {
    before.seek(Math.max(0, target - 1));
    after.seek(target);
    const latest = steps[target - 1];
    const done = target === steps.length && steps.length > 0;
    const current = after.current;
    let product = 1;
    let finished = 0;
    let sheltered = 0;
    let expanded = 0;
    regions.forEach((_, i) => {
      sheltered += after.sheltered(i);
      if (after.expanded[i]! >= 0) expanded += after.expanded[i]!;
      if (i < current || (i === current && after.sent[i] === totals[i]) || done) {
        product *= totals[i]!;
        finished++;
      }
    });
    const sent = after.sent.reduce((sum, n) => sum + n, 0);

    const rows: Row[] = regions.map((_, i) => ({
      label: `Region ${i + 1}`,
      value: count(after.sent[i]!),
      share: totals[i]! > 0 ? after.sent[i]! / totals[i]! : 1,
      color: paintOf(i),
      selected: !done && i === current,
    }));
    rows.push({ label: "Sheltered robots", value: `${count(sheltered)} / ${count(robots)}` });
    if (part === 1) rows.push({ label: "States expanded", value: count(expanded) });
    rows.push({ label: "Product so far", value: finished > 0 ? count(product) : "–" });

    let phase: string;
    let detail: string;
    if (!latest || latest.kind === "regions") {
      phase = `${plural(regions.length, "region")}, ${plural(robots, "robot")}, each in an area of its own`;
      detail = part === 0 ? "Each robot takes its own shortest path to a shelter" : "Every instruction goes to all the robots of a region";
    } else if (latest.kind === "move") {
      const at = after.positions[latest.region]![latest.robot]!;
      const home = regions[latest.region]!.shelters.has(at);
      phase = `Region ${latest.region + 1}, robot ${latest.robot + 1}: ${WORDS[latest.dir]}`;
      detail = home
        ? `In its shelter after ${plural(after.sent[latest.region]!, "instruction")} to the region`
        : `Instruction ${count(after.sent[latest.region]!)} of ${count(totals[latest.region]!)} to the region`;
    } else if (latest.kind === "plan") {
      phase = `Region ${latest.region + 1}: ${plural(latest.length, "broadcast")} at the fewest`;
      detail = `A* expanded ${plural(latest.expanded, "state")}; the pairs of robots alone needed ${count(latest.bound)}`;
    } else {
      const region = latest.region;
      const moved = [...after.positions[region]!].filter((cell, robot) => cell !== before.positions[region]![robot]).length;
      const n = after.positions[region]!.length;
      phase = `Region ${region + 1}, every robot: ${WORDS[latest.dir]}`;
      detail = `${count(moved)} of ${plural(n, "robot")} moved, ${count(after.sheltered(region))} in shelters`;
    }
    if (done) {
      phase = `${count(product)}: the product over ${plural(regions.length, "region")}`;
      detail =
        part === 0
          ? `${plural(instructions, "instruction")}, one robot at a time`
          : `${plural(instructions, "broadcast")}, after ${plural(expanded, "state")} expanded`;
    }

    return {
      progress: { label: part === 0 ? "Instructions" : "Broadcasts", value: `${count(sent)} / ${count(instructions)}` },
      phase,
      detail,
      heading: part === 0 ? "Instructions by region" : "Broadcasts by region",
      rows,
    };
  };
};
