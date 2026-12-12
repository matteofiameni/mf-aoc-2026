import type { Day } from "../../engine/types.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { type Input, parse, part1, type Step } from "./solver.ts";

export const day12: Day<Input, Step> = {
  number: 12,
  // The second star comes without a second puzzle.
  stars: 2,
  goals: ["Find the fewest steps from the leftmost column of the workshop to the rightmost, after eight recursive expansions."],
  explanation: [
    "The workshop is far too large to draw: after eight expansions a side holds 19¹⁰ cells in the real input. Instead every room is built as a block, one level at a time, from the mundane rooms up to the root, and a block keeps only what its neighbours can see: the doorways of its outer walls that lead to another of them, and the fewest steps between each pair.",
    "A mundane room gets its distances from a breadth-first search between its four doorways. A block of the next level is a square of tiles, each a block of the level below; its graph has a node per live doorway of each tile, joined inside a tile by the tile's own distances and across a shared wall in one step to the doorway facing it. Dijkstra from each doorway of the outer wall gives the block's distances, and doorways that reach no other are dropped.",
    "The size of a block never enters the work, only how many doorways stay live. In the real input every template joins the middle doorways of its outer walls the way its room joins its own, so a block keeps at most four, and the search is the same few hundred nodes at every level. The answer is the shortest way between a left and a right doorway of the root at the top level.",
    "The floor plan shows the template of the block being composed: crates where a tile is solid, belts toward the sides that lead somewhere, the shortest ways between the doorways of the block lit, and a parcel riding the longest. The rack behind it gets a pallet per block, a shelf per level, as tall as the block's longest way on a logarithmic scale.",
  ],
  parse,
  parts: [part1],
  sample,
  reporter,
  scene: async () => (await import("./scene.ts")).scene,
};
