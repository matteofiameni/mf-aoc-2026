# Day 12: Shipping

[Read the puzzle](https://adventofcode.com/2026/day/12)

![Part 1 at step 163 of 325: the floor plan of room W at level 5, crates on its solid tiles and belts on the others, the shortest ways between its three live doorways lit, and the rack behind it with a pallet for every block composed so far.](../../docs/days/12.jpg)

The schematic lists rooms of square size. Each room has a template, a square of room names
deployed in recursive mode, and a map of walls and floor deployed in mundane mode, with one
doorway on each outer wall. The workshop is room `T` in recursive mode, expanded eight times
and then deployed in mundane mode. The answer is the fewest steps, up, down, left or right,
from an empty cell of the leftmost column to one of the rightmost. After eight expansions a
side of the real input this was solved on holds 19¹⁰ cells, so the map is never drawn.

Every room is built as a block instead, one level at a time, from the mundane rooms up to the
root. A block keeps only what its neighbours can see: the doorways of its outer walls that
lead to another of them, and the fewest steps between each pair. A mundane room gets these
from a breadth-first search between its four doorways. A block of the next level is a square
of tiles, each a block of the level below. Its graph has a node per live doorway of each
tile, joined inside a tile by the tile's own distances and across a shared wall, in one step,
to the doorway facing it at the same cell. Dijkstra from each doorway on the outer wall gives
the block's distances, and doorways that reach no other one are dropped as dead ends. The
answer is the shortest way between a left and a right doorway of the root at the top level.

The size of a block never enters the work, only how many doorways stay live. In the real input
every template joins the middle doorways of its outer walls the way its room's map joins its
own, so a block keeps at most four doorways at any level. The run is
O(L · k · b · t·p log(t·p)) for L levels, k rooms, t tiles per template, p live doorways
per tile and b on the outer wall of a block, each at most four here. The distances stay
below 2⁵³, and the solver checks it. The second star comes without a second puzzle.

Each step is one block composed. The floor plan shows its template: crates stacked where a
tile is solid, belts from the middle of every other tile toward the sides that lead
somewhere, and a gate at each doorway of the outer wall, green where it leads to another.
The shortest ways between the block's doorways light their belts, and a parcel rides the
longest. Behind the floor a rack holds a pallet per block, a shelf per level, as tall as the
block's longest way on a logarithmic scale. The finale is the root after the last expansion,
with the parcel crossing it from the left wall to the right.

The sample has the shape of a real input: 36 rooms of 19 × 19, three for each of the twelve
ways a room can join its doorways, none, a pair, three or all four. A map is a maze on its
odd cells, a uniform spanning tree cut just above each doorway it leaves out. A template is a
maze of tiles: a spanning tree of the square whose dead ends are walled off or looped back to
a neighbour, until every tile joins none, two, three or four sides, and each tile is a room
that joins the same sides.
