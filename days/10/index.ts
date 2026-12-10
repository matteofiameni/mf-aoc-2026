import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { parse, part1, part2, type Input, type Step } from "./solver.ts";

export const day10: Day<Input, Step> = {
  number: 10,
  stars: 2,
  goals: [
    "Move every robot of each region into a shelter with the fewest instructions, one robot at a time, and multiply the counts of the regions.",
    "Do the same when every instruction goes to all the robots of a region at once, and multiply the counts of the regions.",
  ],
  explanation: [
    "Each region is a map of paths, crystals, robots and shelters. A robot moves one tile up, down, left or right, never onto a crystal. Every robot has an area of its own, walled off by crystals, with a shelter in it, so robots never meet.",
    "Part 1 sends each instruction to a single robot. With areas apart, the fewest for a region is the sum of each robot's shortest path to a shelter, found breadth-first.",
    "Part 2 broadcasts: every robot of the region follows the instruction if nothing is in the way, and stays put otherwise. The search runs over the positions of all the robots together, as A*.",
    "Its estimate is exact for every pair of robots alone, computed backwards from every pair of shelters; the largest over the pairs never overestimates, so the first plan that shelters everyone is the shortest.",
    "On the wrapping floor every region is a slab with crystals of ice for walls and a green pad on every shelter. Robots leave a trail in the paint of their region, bump against a crystal they cannot pass, and glow green once sheltered.",
  ],
  parse,
  parts: [part1, part2],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
