import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { parse, part1, part2, type Input, type Step } from "./solver.ts";

export const day06: Day<Input, Step> = {
  number: 6,
  stars: 2,
  goals: [
    "Find the light exactly in the middle of the square grid the wires describe.",
    "Turn and flip the grid so that lights 1, 2 and 3 sit on their coordinates, then find light 2026.",
  ],
  explanation: [
    "The manual lists wires, not places. In a square grid only the four corners have two wires, and a light's distance from a corner, counted in wires, is its row plus its column seen from that corner.",
    "Part 1 runs a breadth-first wave from each corner. In a grid of side n the middle light is the only one n − 1 wires from all four corners.",
    "Part 2 places every light from two waves, from corner A and from B, the next corner along a side: a light d_A wires from A and d_B from B sits in column (d_A − d_B + n − 1) / 2 and row d_A minus that column.",
    "Then it tries the eight ways to turn and flip a square, each moved so that light 1 lands on its coordinates, until lights 2 and 3 land on theirs. Three anchors not on one line leave a single way.",
    "In the silo farm every light is a silo and every wire a pipe. Each wave paints the wedge of the roof facing its corner on the silos it reaches; in part 2 the farm turns and flips over the three anchor posts until every post meets its silo.",
  ],
  parse,
  parts: [part1, part2],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
