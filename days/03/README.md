# Day 3: Press shop

[Read the puzzle](https://adventofcode.com/2026/day/3)

![Part 2 at tree 115 of 179: the press shop floor with the squares found so far drawn between trees, grouped by size.](../../docs/days/03.jpg)

Every square has exactly one edge that points right and not upwards (dc > 0, dr ≥ 0)
with the square on its clockwise side, so the solver counts each square once, from the
tree where that edge starts. The other two corners are the edge turned a quarter
clockwise, `(dr, dc) → (dc, −dr)`, and a flat array of the map checks each in O(1).

Part 1 only accepts horizontal edges: each tree is paired with the trees to its right on
the same row. Runs in O(Σ kᵣ²) for kᵣ trees on row r. Part 2 lets the edge tilt, so the
far end can be any tree to the right on the same row or below. Runs in O(t²) for t trees.

Both parts yield one step per tree, with the squares it owns. In the scene the map is a
die plate with a punch per tree. The press head visits the punches in reading order and
stamps every square it finds into the sheet, colored by the length of its side. Punches
grow taller the more squares they are a corner of.
