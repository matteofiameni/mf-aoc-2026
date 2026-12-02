import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { parse, part1, part2, type Step } from "./solver.ts";

export const day02: Day<number[], Step> = {
  number: 2,
  stars: 2,
  goals: [
    "Starting on red, find the total distance the robot travels.",
    "Rearrange the program so every move is as long as possible, then find the total distance.",
  ],
  explanation: [
    "The waypoints repeat the same six colors, red, orange, yellow, green, blue and violet, so the distance to the next waypoint of a color depends only on the two colors: it is always between 1 and 6 steps.",
    "Part 1 reads the program once, adds the distance of each instruction and remembers where the robot stopped. No waypoint is ever stored.",
    "Part 2 only needs how many instructions of each color are left. From color c the longest move is c itself, 6 steps, then the color before it, 5 steps, and so on, so the solver tries at most six colors per move.",
    "In the foundry the waypoints form a ring of crucibles. Every crucible grows hotter and taller each time the robot stops on it, and the total distance is cast in the middle.",
  ],
  parse,
  parts: [part1, part2],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
