import type { Report, Reporter, Row } from "../../engine/types.ts";
import { ITEM, text, type Step } from "./solver.ts";

type Run = Extract<Step, { kind: "run" }>;
type Back = Extract<Step, { kind: "back" }>;

const count = (n: number | bigint) => n.toLocaleString("en-US");
const plural = (n: number | bigint, word: string, many = `${word}s`) => `${count(n)} ${n === 1 || n === 1n ? word : many}`;
const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** Short enough for a row of the table: in full up to a billion, past it in powers of ten. */
const short = (n: bigint) => {
  const digits = (n < 0n ? -n : n).toString();
  if (digits.length <= 10) return count(n);
  const power = [...String(digits.length - 1)].map((d) => SUPERSCRIPT[Number(d)]).join("");
  return `${n < 0n ? "−" : ""}${digits[0]}.${digits.slice(1, 4)} × 10${power}`;
};

/** Part 1: the accumulator line by line. */
function forward(runs: Run[]): (target: number) => Report {
  const total = runs.length;
  // Running tallies after each step, so any step reads in constant time.
  const ran = [0];
  const mirrored = [0];
  for (const step of runs) {
    ran.push(ran.at(-1)! + (step.taken ? 1 : 0));
    mirrored.push(mirrored.at(-1)! + (step.taken && step.instruction.kind === "reflect" ? 1 : 0));
  }

  return (target) => {
    const k = Math.max(0, Math.min(total, target));
    const latest = runs[k - 1];
    const acc = latest ? latest.after : ITEM;
    const done = k === total && total > 0;
    const skipped = k - ran[k]!;

    const rows: Row[] = [
      { label: "Accumulator", value: short(acc), selected: !done },
      { label: "Run", value: count(ran[k]!), share: total > 0 ? ran[k]! / total : 0 },
      { label: "Skipped", value: count(skipped), share: total > 0 ? skipped / total : 0 },
      { label: "Mirrored", value: count(mirrored[k]!) },
    ];

    let phase: string;
    let detail: string;
    if (!latest) {
      phase = `${plural(total, "instruction")}, the accumulator at item ${count(ITEM)}`;
      detail = "Each line runs once, top to bottom";
    } else if (done) {
      phase = `Location ${count(acc)}`;
      detail = `${plural(ran[k]!, "instruction")} of ${count(total)} ran, ${count(skipped)} skipped`;
    } else {
      const { line, instruction, before, after, taken } = latest;
      phase = `Line ${count(line + 1)}: ${text(instruction)}`;
      detail = taken
        ? `${count(before)} becomes ${count(after)}`
        : `Skipped: ${count(before)} is not ${instruction.test!.op === "<" ? "below" : "above"} ${count(instruction.test!.y)}`;
    }

    return { progress: { label: "Lines", value: `${count(k)} / ${count(total)}` }, phase, detail, heading: "The accumulator", rows };
  };
}

/** Part 2: the locations that reach the item, from the last line up. */
function backward(backs: Back[]): (target: number) => Report {
  const lines = Math.max(0, backs.length - 1);
  const most = backs.reduce((top, step) => Math.max(top, step.ranges), 1);

  return (target) => {
    const k = Math.max(0, Math.min(backs.length, target));
    const latest = backs[k - 1];
    const undone = Math.max(0, k - 1);
    const done = k === backs.length && backs.length > 0;
    const counted = latest ? latest.count : 1n;
    const ranges = latest ? latest.ranges : 1;

    const rows: Row[] = [
      { label: "Locations", value: short(counted), selected: !done },
      { label: "Ranges", value: count(ranges), share: ranges / most },
      { label: "Lowest", value: short(latest ? latest.low : ITEM) },
      { label: "Highest", value: short(latest ? latest.high : ITEM) },
    ];

    let phase: string;
    let detail: string;
    if (!latest || !latest.instruction) {
      phase = `Item ${count(ITEM)}, after the last of ${plural(lines, "line")}`;
      detail = "Each line undone maps every range back: shifted or mirrored where its condition holds, kept where it does not";
    } else if (done) {
      phase = `${count(counted)} locations produce item ${count(ITEM)}`;
      detail = `In ${plural(ranges, "range")}, from ${count(latest.low)} to ${count(latest.high)}`;
    } else {
      phase = `Before line ${count(latest.line + 1)}: ${text(latest.instruction)}`;
      detail = `${plural(counted, "location")} in ${plural(ranges, "range")} still reach the item`;
    }

    return { progress: { label: "Lines undone", value: `${count(undone)} / ${count(lines)}` }, phase, detail, heading: "Locations of the item", rows };
  };
}

export const reporter: Reporter<Step> = (steps, part) =>
  part === 0
    ? forward(steps.flatMap((step) => (step.kind === "run" ? [step] : [])))
    : backward(steps.flatMap((step) => (step.kind === "back" ? [step] : [])));
