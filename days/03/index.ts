import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { parse, part1, part2, type Forest, type Step } from "./solver.ts";

export const day03: Day<Forest, Step> = {
  number: 3,
  stars: 2,
  goals: [
    "Count the grid-aligned squares with a tree on each corner.",
    "Count the squares with a tree on each corner, at any rotation.",
  ],
  explanation: [
    "Every square has exactly one edge that points right and not upwards with the square on its clockwise side. Counting only that edge counts every square once.",
    "Part 1 pairs each tree with the trees to its right on the same row. An edge of length d needs two more trees d rows below, and the map answers each check in constant time.",
    "Part 2 lets the edge tilt: the far end can be any tree to the right on the same row or below. The other two corners are the edge turned a quarter clockwise, so each pair still costs two checks.",
    "In the press shop the map is a die plate with a punch for every tree. The press head visits the punches in reading order and stamps each square it finds into the sheet below, colored by its size.",
  ],
  parse,
  parts: [part1, part2],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
