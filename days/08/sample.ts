import { random, shuffle } from "../../engine/random.ts";

/** Seed and password at the scale of a real input. */
const SEED = 8;
const LENGTH = 16;
const START = { from: 1000, span: 500 };

/** Eight different letters, a start near a thousand and sixteen letters to read. */
export function sample(): string {
  const next = random(8);
  const letters = shuffle([..."abcdefghijklmnopqrstuvwxyz"], next).slice(0, SEED);
  const start = START.from + Math.floor(next() * START.span);
  return [`Seed: ${letters.join("")}`, `Password start: ${start}`, `Password length: ${LENGTH}`].join("\n");
}
