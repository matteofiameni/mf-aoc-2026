import type { Reporter, Row } from "../../engine/types.ts";
import { paints } from "./color.ts";
import { BARREL, SHOVEL, type How, type Rule, type Step } from "./solver.ts";

const HOWS: { how: How; label: string }[] = [
  { how: "at", label: "Given coordinates" },
  { how: "offset", label: "Offset from a location" },
  { how: "between", label: "Halfway between two" },
  { how: "back", label: "Worked back" },
  { how: "solved", label: "Solved together" },
];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The instruction as the document writes it. */
export function describe(rule: Rule): string {
  if (rule.kind === "at") return `${rule.name} is at ${rule.at.join(",")}`;
  if (rule.kind === "offset") {
    const signed = rule.by.map((value) => (value < 0 ? `${value}` : `+${value}`)).join(",");
    return `${rule.name} is ${signed} from ${rule.from}`;
  }
  return `${rule.name} is between ${rule.ends.join(" and ")}`;
}

export const reporter: Reporter<Step> = (steps, part) => {
  const target = part === 0 ? SHOVEL : BARREL;
  const total = steps[0]?.total ?? 0;
  // Part 1 only follows instructions forward; part 2 adds the other two ways.
  const hows = part === 0 ? HOWS.slice(0, 3) : HOWS;
  let byHow = hows.map(() => 0);
  let applied = 0;

  return (step) => {
    if (step < applied) {
      byHow = hows.map(() => 0);
      applied = 0;
    }
    for (; applied < step; applied++) {
      for (const { how } of steps[applied]!.placed) byHow[hows.findIndex((entry) => entry.how === how)]!++;
    }

    const latest = steps[step - 1];
    const done = step === steps.length && latest?.placed.some(({ name }) => name === target);
    const rows: Row[] = hows.map(({ how, label }, i) => ({
      label,
      value: byHow[i]!,
      share: total > 0 ? byHow[i]! / total : 0,
      color: paints[how],
      selected: !done && latest !== undefined && latest.placed.some((placement) => placement.how === how),
    }));
    const solve = latest?.solve;
    if (part === 1) {
      const read = solve?.read ?? 0;
      const rules = steps[0]?.solve?.rules ?? 0;
      rows.push({ label: "Instructions read", value: `${read} / ${rules}`, share: rules > 0 ? read / rules : 0 });
    }

    let phase: string;
    let detail: string;
    if (!latest) {
      phase =
        part === 0
          ? `${plural(total, "location")} could lead to the ${target}`
          : `${plural(total, "location")} are connected to the ${target}`;
      detail = "Locations given outright are placed first";
    } else {
      const [first] = latest.placed;
      phase =
        latest.placed.length === 1
          ? `${first!.name} is at ${first!.at.join(",")}`
          : `${latest.placed.length} locations solved together, ${first!.name} at ${first!.at.join(",")} among them`;
      detail = `Line ${latest.rule.line}: ${describe(latest.rule)}`;
      if (solve) detail += `; ${plural(solve.rank, "independent instruction")} so far`;
    }
    if (done) {
      const { at } = latest!.placed.find(({ name }) => name === target)!;
      phase = `The ${target} is at ${at.join(",")}`;
    }

    return {
      progress: { label: "Locations", value: `${latest?.known ?? 0} / ${total}` },
      phase,
      detail,
      heading:
        part === 0 ? `Locations placed, of ${total} traced, by instruction` : `Locations fixed, of ${total} connected, by how`,
      rows,
    };
  };
};
