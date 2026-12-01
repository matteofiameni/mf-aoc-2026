import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { parse, part1, part2, type Step } from "./solver.ts";

export const day01: Day<number[], Step> = {
  number: 1,
  stars: 2,
  goals: [
    "Find the three IDs that appear most often and multiply them.",
    "Find the three IDs that appear least often and multiply them.",
  ],
  explanation: [
    "Every container carries an ID. The solver reads the list once and keeps a counter per ID, so each container costs a single lookup.",
    "Once the list ends, the counters are sorted and the first three IDs are multiplied. Part 1 sorts from the most common, part 2 from the least common.",
    "In the yard each ID owns one plot, sorted by number. Its color comes from the ID itself, one digit each for red, green and blue, so containers with the same ID always match.",
  ],
  parse,
  parts: [part1, part2],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
