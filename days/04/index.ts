import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { parse, part1, part2, type Step } from "./solver.ts";

export const day04: Day<string[], Step> = {
  number: 4,
  stars: 2,
  goals: [
    "Find the fewest printer instructions for each barcode and add them up.",
    "Join the list into one barcode and find the fewest instructions that print it.",
  ],
  explanation: [
    "The printer repeats its program, so stripe i comes from instruction i mod p. A program of length p exists when, for every remainder, the readable stripes with that remainder show one color; unreadable stripes accept any color.",
    "The solver tries p = 1, 2, 3 and so on. Each try reads the stripes once and stops at the first clash, two stripes that share an instruction but not a color. The barcode's own length always works, so the search ends.",
    "Part 2 joins the lines into one barcode and runs the same search. A clash needs two stripes on the same instruction, so it can only appear from the second round of the program on.",
    "In the robot cell the barcode is wound on a print drum whose circumference is the period: each column of the drum is one instruction. The reader sweeps the drum and stops on the first column with two colors; once every column agrees, the printer fills the gaps.",
  ],
  parse,
  parts: [part1, part2],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
