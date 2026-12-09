import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { parse, part1, part2, type Input, type Step } from "./solver.ts";

export const day09: Day<Input, Step> = {
  number: 9,
  stars: 2,
  goals: [
    "Deduce the shape of every damaged trace that can only be one shape, and add up the print times of the traces known.",
    "Repair every damaged trace so that all the traces form a single closed loop, and add up the print times.",
  ],
  explanation: [
    "Every tile that is not an obstruction holds one of six traces, each connecting two of its sides. Two neighbours must agree: a side connects exactly when the side facing it connects. The edge of the board and the obstructions take no connection.",
    "Part 1 keeps, for each damaged tile, the traces it could still be, and drops a trace as soon as one of its sides disagrees with every trace left to the neighbour on that side. A dropped trace can make a neighbour lose one in turn, so the tile's neighbours are checked again. A tile left with one trace is deduced.",
    "Part 2 works on the wires between neighbours instead. Every tile takes exactly two: a tile with two laid rules out its others, and a tile with only two left lays them. A wire that would join the two ends of one path is ruled out, since it would close a loop before every tile is on it.",
    "When nothing more follows, the search guesses a wire at the end of a path, first laid and then ruled out, and retreats from a guess that leads to a contradiction.",
    "On the test bench the mainboard has an arm for every connection: tin on the undamaged traces, painted by its trace once a damaged tile is complete, and a chip on every obstruction. Part 1 raises the traces as they are deduced; part 2 grows the wires, glowing yellow when guessed, and fades in red what a retreat takes back. At the end a pulse runs once around the loop.",
  ],
  parse,
  parts: [part1, part2],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
