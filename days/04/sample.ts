import { random } from "../../engine/random.ts";
import { COLORS } from "./solver.ts";

/** Stripes in the whole list and instructions in the hidden program, at the scale of a real input. */
const STRIPES = 20000;
const PROGRAM = 1500;

/**
 * One long barcode printed by a hidden program, with most stripes unreadable, then cut into
 * short lines. Each line on its own repeats in its own way; joined they repeat the program.
 */
export function sample(): string {
  const next = random(4);
  const pick = (limit: number) => Math.floor(next() * limit);
  const program = Array.from({ length: PROGRAM }, () => COLORS[pick(COLORS.length)]!);
  const tape = Array.from({ length: STRIPES }, (_, i) => (next() < 0.58 ? "?" : program[i % PROGRAM]!)).join("");
  const lines: string[] = [];
  for (let start = 0; start < STRIPES; ) {
    const length = 2 + pick(7);
    lines.push(tape.slice(start, start + length));
    start += length;
  }
  return lines.join("\n");
}
