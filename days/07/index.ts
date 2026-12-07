import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { parse, part1, part2, type Input, type Step } from "./solver.ts";

export const day07: Day<Input, Step> = {
  number: 7,
  stars: 2,
  goals: [
    "Follow the location instructions to the coordinates of the emergency backup shovel.",
    "Find the coordinates of the X, which the instructions only fix all together.",
  ],
  explanation: [
    "Each instruction places a location outright, as an offset from another location, or halfway between two. A location can be described more than once, and many instructions mention locations that nothing describes.",
    "Part 1 walks back from the SHOVEL through every instruction to the locations it could depend on, then places them forward: an instruction fires as soon as all the locations it needs are known, so a dead end or a cycle never fires.",
    "In part 2 the X sits halfway to a location nothing describes. Every instruction is a linear equation: X = c, Y − X = d, 2Z − X − Y = 0. The solver reads first the instructions with at most one unknown, forward or back, and when it is stuck the next one connected to the X.",
    "It keeps the equations in reduced row echelon form with exact fractions, so a location is fixed as soon as its row has no other unknown, even when no single instruction places it. An equation that reduces to 0 = c would contradict the others.",
    "In the boiler house every location is a valve on the floor plan, painted by how it got its place. Each new valve rises at the end of the pipes from the valves of its instructions, until the location the part asks for lights up.",
  ],
  parse,
  parts: [part1, part2],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
