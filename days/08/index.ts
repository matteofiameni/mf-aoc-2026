import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { parse, part1, part2, type Input, type Step } from "./solver.ts";

export const day08: Day<Input, Step> = {
  number: 8,
  stars: 2,
  goals: [
    "Extend the seed until it holds the password, then read the password out of it.",
    "Read the password a hundred trillion letters further on, where the string can no longer be built.",
  ],
  explanation: [
    "Step n of the algorithm copies the n letters that start at letter n to the end of the string, in reverse order. The string grows by one letter more on each step, so after n steps it is the seed plus n(n + 1)/2 letters.",
    "Part 1 runs the algorithm until the string reaches the last letter of the password, then reads it. That takes about the square root of twice the start in steps.",
    "Part 2 adds 100,000,000,000,000 to the start: building that string would take a hundred terabytes. Every letter of a block is a copy of a letter earlier on, so each letter of the password is traced back instead.",
    "The letter at a position lies in the block of the step n where the length first passes it, found with a square root. Its k-th letter copies the letter at 2n − 2 − k. Each hop lands near 2n, so the position falls from 10¹⁴ to about 10⁷ in one hop, and in a few more it is in the seed.",
    "On the assembly floor the string is laid out as a triangle, one row per step. In part 1 each row is assembled from the letters it copies; in part 2 each letter of the password climbs down a tower, one floor per hop, scaled by the logarithm of its position, until it reaches the seed.",
    "The scale on the left counts factors of ten: each hop takes about the square root of the position, so the floors halve their height on the scale. Neighbouring letters share their first floors, since their positions differ by one; once a letter lands on the seed, its whole chain takes the paint of the seed letter it copies.",
  ],
  parse,
  parts: [part1, part2],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
