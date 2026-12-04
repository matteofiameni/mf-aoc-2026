import type { Reporter, Row } from "../../engine/types.ts";
import { palette } from "./color.ts";
import { COLORS, type Step } from "./solver.ts";

/** Part 1 groups the programs by length; the last group holds every longer one. */
const LENGTHS = 8;
/** Part 2 groups the rejected periods by the round of the tape where the clash appears. */
const rounds = [
  { name: "round 2", paint: "#e8c13a" },
  { name: "round 3", paint: "#e07b28" },
  { name: "round 4", paint: "#c8402e" },
  { name: "round 5 or later", paint: "#8a4fb8" },
];

/** Round of the tape, from 1, where a stripe falls when the tape is wound with the given period. */
export const roundOf = (stripe: number, period: number) => Math.floor(stripe / period) + 1;

const colorName = (char: string) => palette[COLORS.indexOf(char)]!.name;

export const reporter: Reporter<Step> = (steps, part) => {
  const barcodes = (steps.at(-1)?.index ?? -1) + 1;
  let lengths = new Array<number>(LENGTHS).fill(0);
  let late = rounds.map(() => 0);
  let printed = 0;
  let instructions = 0;
  let applied = 0;

  return (target) => {
    if (target < applied) {
      lengths = new Array<number>(LENGTHS).fill(0);
      late = rounds.map(() => 0);
      printed = 0;
      instructions = 0;
      applied = 0;
    }
    for (; applied < target; applied++) {
      const { period, clash } = steps[applied]!;
      if (clash) {
        late[Math.min(rounds.length, roundOf(clash[1], period)) - 2]!++;
      } else {
        lengths[Math.min(LENGTHS, period) - 1]!++;
        printed++;
        instructions += period;
      }
    }

    const latest = steps[target - 1];
    const done = target === steps.length && steps.length > 0;
    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

    let detail = part === 0 ? "No barcode reprinted yet" : "The whole list is one barcode";
    if (latest?.clash) {
      const [first, second] = latest.clash;
      detail = `Stripes ${first + 1} and ${second + 1} share instruction ${(first % latest.period) + 1} but read ${colorName(latest.barcode[first]!)} and ${colorName(latest.barcode[second]!)}`;
    } else if (latest?.program) {
      detail = part === 0
        ? `Prints with ${latest.program}, ${plural(instructions, "instruction")} in total`
        : `Every column agrees: ${plural(latest.period, "instruction")} print the barcode`;
    }

    let rows: Row[];
    if (part === 0) {
      const scale = Math.max(1, ...lengths);
      rows = lengths.map((count, i) => ({
        label: i === LENGTHS - 1 ? `${LENGTHS} or more` : plural(i + 1, "instruction"),
        value: count,
        share: count / scale,
        color: "#c9822e",
        selected: !done && latest?.program !== null && latest !== undefined && Math.min(LENGTHS, latest.period) === i + 1,
      }));
    } else {
      const scale = Math.max(1, ...late);
      const newest = latest?.clash ? Math.min(rounds.length, roundOf(latest.clash[1], latest.period)) - 2 : -1;
      rows = rounds.map(({ name, paint }, i) => ({
        label: name,
        value: late[i]!,
        share: late[i]! / scale,
        color: paint,
        selected: !done && newest === i,
      }));
    }

    return {
      progress:
        part === 0
          ? { label: "Barcodes", value: `${printed} / ${barcodes}` }
          : { label: "Periods tried", value: `${target} / ${steps.length}` },
      phase: done
        ? part === 0
          ? "Every barcode reprinted"
          : `Shortest program found: ${plural(latest!.period, "instruction")}`
        : latest
          ? part === 0
            ? `Barcode ${latest.index + 1} of ${barcodes}, ${latest.barcode}: period ${latest.period}`
            : `Period ${latest.period}: ${latest.clash ? "rejected" : "accepted"}`
          : "Waiting on the first period",
      detail,
      heading: part === 0 ? "Barcodes by program length" : "Periods rejected, by round of the clash",
      rows,
    };
  };
};
