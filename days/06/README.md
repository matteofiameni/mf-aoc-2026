# Day 6: Silo farm

[Read the puzzle](https://adventofcode.com/2026/day/6)

![Part 1 at front 203 of 324: the farm of 41 by 41 silos, with the roofs painted by the waves from the first two corners and the third wave halfway across, its front lit along the middle diagonal.](../../docs/days/06.jpg)

The manual lists wires, not places. In a square grid of side n only the four corners have
two wires, and a light's distance from a corner, counted in wires, is its row plus its
column seen from that corner. The solver checks the shape first: n² lights, 2·n·(n − 1)
wires and four corners.

Part 1 runs a breadth-first wave from each corner, one front per distance. The middle light
is the only one n − 1 wires from all four. Runs in O(V) for V lights.

Part 2 places every light from two waves, from corner A and from B, the next corner along a
side: a light d_A wires from A and d_B from B sits in column (d_A − d_B + n − 1) / 2 and
row d_A minus that column; every wire must then join two neighbours. It tries the eight
ways to turn and flip a square, each moved so that light 1 lands on its coordinates, until
lights 2 and 3 land on theirs. The anchors and light 2026 are the puzzle's constants.
Runs in O(V).

Each step is one front of a wave, or one orientation tried. In the scene every light is a
silo and every wire a pipe; a silo's flat roof has four wedges, one per corner, each facing
its corner and painted when that corner's wave reaches the silo. In part 2 the farm turns
and flips over three anchor posts, which turn green when their silo lands on them.
