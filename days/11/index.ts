import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { parse, part1, part2, type Input, type Step } from "./solver.ts";

export const day11: Day<Input, Step> = {
  number: 11,
  stars: 2,
  goals: [
    "Run the logistics software on item 2026 and read the location it reports.",
    "Count every location, of any integer, that the software turns into item 2026.",
  ],
  explanation: [
    "The software is a list of instructions on a single register, the accumulator. An instruction either adds a constant or subtracts the accumulator from one, a mirror around half that constant. It may carry a condition, a strict comparison with a threshold, and runs only if the condition holds.",
    "Part 1 starts the accumulator at the item number and runs every line once, top to bottom, with arbitrary precision, since the values reach a hundred trillion.",
    "Part 2 runs the program backwards from the item. On either side of its threshold an instruction is a shift or a mirror, one to one, so the values before a line that lead into a range are its image moved back where the condition holds and the range itself where it does not. The locations stay a union of ranges, joined where they touch, and their sizes add up to the answer.",
    "In the cold store the width of the aisle is the accumulator on a signed logarithmic scale, with a mark at every power of ten. Each line is a rack across the aisle: a gate of ice at a threshold, with frost on the side it lets through, and the pivot of a mirror.",
    "In part 1 the crate of the accumulator slides for an addition, hops across for a mirror and goes straight on when a condition skips the line. In part 2 a front walks back up the aisle from the item, and the floor frosts over where the locations that still reach it lie: one strip that widens at every fold, then breaks into bands.",
  ],
  parse,
  parts: [part1, part2],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
