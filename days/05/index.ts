import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { parse, part1, part2, type Input, type Step } from "./solver.ts";

export const day05: Day<Input, Step> = {
  number: 5,
  stars: 2,
  goals: [
    "Add up every number the microwave can show after at most three button presses.",
    "Add up every number the four-digit screen can show after any number of presses.",
  ],
  explanation: [
    "The screen starts at 0 and each button turns the number on screen into another one. The numbers reachable in k presses are the numbers reachable in k - 1 presses, each pressed with every button.",
    "The solver goes breadth first: it presses every number of one round with every button and keeps only the numbers it has not seen, so each number is reached with the fewest presses and is counted once. Part 1 stops after three rounds.",
    "In part 2 a press that would need a fifth digit does nothing, so every value stays between 0 and 9999. The search ends when a round finds no new number, after at most 10,000 numbers.",
    "On the paint line every number has its own swatch on a board of 100 by 100: hundreds along one side, tens and units along the other. Each press draws an arc from the number on screen to the one it reaches and paints its swatch with the number of presses.",
  ],
  parse,
  parts: [part1, part2],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
