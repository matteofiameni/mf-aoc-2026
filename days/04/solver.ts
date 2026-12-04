import type { Solver } from "../../engine/types.ts";

/** Colors a barcode can show; `?` marks a stripe that cannot be read. */
export const COLORS = "roygbv";
export const UNKNOWN = "?";

/**
 * One step per period tried. `clash` holds the first readable stripe of the column and the
 * first one that disagrees with it; without a clash, `program` is what the printer receives,
 * with `?` where any color will do.
 */
export type Step = {
  type: "period";
  /** Index of the barcode in the list; always 0 in part 2. */
  index: number;
  barcode: string;
  period: number;
  clash: [number, number] | null;
  program: string | null;
};

/** One barcode per line; empty lines are ignored. */
export function parse(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .filter((line) => line.length > 0)
    .map((line, index) => {
      for (const char of line) {
        if (char !== UNKNOWN && !COLORS.includes(char)) throw new Error(`line ${index + 1}: "${char}" is not a color`);
      }
      return line;
    });
}

/**
 * Tries a period: stripe i is printed by instruction i mod p, so the readable stripes of each
 * column must agree. Returns the program, or the two stripes that disagree first.
 */
export function attempt(barcode: string, period: number): { clash: [number, number] } | { program: string } {
  const program = new Array<string>(period).fill(UNKNOWN);
  const first = new Array<number>(period).fill(-1);
  for (let i = 0; i < barcode.length; i++) {
    const color = barcode[i]!;
    if (color === UNKNOWN) continue;
    const column = i % period;
    if (first[column] === -1) {
      first[column] = i;
      program[column] = color;
    } else if (program[column] !== color) return { clash: [first[column]!, i] };
  }
  return { program: program.join("") };
}

/** Tries every period from 1 up; the barcode's own length always works, so the search ends. */
function* shortest(barcode: string, index: number): Generator<Step, number, void> {
  for (let period = 1; ; period++) {
    const result = attempt(barcode, period);
    const clash = "clash" in result ? result.clash : null;
    const program = "program" in result ? result.program : null;
    yield { type: "period", index, barcode, period, clash, program };
    if (program !== null) return period;
  }
}

export const part1: Solver<string[], Step> = function* (barcodes) {
  let total = 0;
  for (const [index, barcode] of barcodes.entries()) total += yield* shortest(barcode, index);
  return total;
};

/** The line breaks were never part of the barcode: the whole list is one long barcode. */
export const part2: Solver<string[], Step> = function* (barcodes) {
  return yield* shortest(barcodes.join(""), 0);
};
