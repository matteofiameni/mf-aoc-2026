# Day 10: Wrapping

[Read the puzzle](https://adventofcode.com/2026/day/10)

![Part 2 at step 363 of 725: five regions on the wrapping floor, crystal walls in ice, trails in the paint of each region, and the two robots of the largest region halfway through.](../../docs/days/10.jpg)

Each region is a map of paths, crystals, robots and shelters. A robot moves one tile up,
down, left or right, never onto a crystal. The parser checks what the puzzle input shows:
every robot has an area of its own, walled off by crystals, with at least one shelter in
it. Robots therefore never meet, and no two of them compete for a shelter.

Part 1 sends each instruction to a single robot. With the areas apart, the fewest
instructions for a region are the sum of each robot's shortest path to a shelter, found
breadth-first. The answer is the product over the regions. The run is O(c) for c cells.

Part 2 broadcasts: every robot of a region follows each instruction if no crystal is in the
way, and stays put otherwise. The search is A* over the positions of all the robots
together. Its estimate is the largest, over every pair of robots, of the exact number of
broadcasts that shelter the pair alone, found by a search backwards from every pair of
shelters. A pair never needs more than the whole group, and one broadcast brings a pair at
most one closer, so the estimate is admissible and consistent: the first plan taken from
the frontier is the shortest. The tables cost O(r² · a²) for r robots in areas of a cells;
the search itself depends on how tight the estimate is, and the state space grows as aʳ.

Each step of part 1 is one instruction to one robot; each step of part 2 is one broadcast,
after a step that reports how many states the search of the region expanded. Robots leave a
trail in the paint of their region, bump against a crystal they cannot pass, and glow
green once on a shelter. The camera follows the region at work and pulls back for the
finale.

The sample has the shape of a real input: five regions of areas side by side, with 4, 12,
5, 3 and 2 areas of 4 × 4, 3 × 3, 4 × 4, 8 × 8 and 24 × 24 cells. Each area is a perfect maze
carved by a randomised depth-first walk, with its robot in the top left cell and its
shelter in the bottom right.
