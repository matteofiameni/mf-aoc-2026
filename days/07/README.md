# Day 7: Boiler house

[Read the puzzle](https://adventofcode.com/2026/day/7)

![Part 2 at step 351 of 677: the floor plan of the boiler house with 351 locations fixed, painted by how each got its place, the ones worked back scattered round the edge, and the pipes of the instructions already complete.](../../docs/days/07.jpg)

Each instruction places a location outright, as an offset from another location, or halfway
between two. A location can be described more than once, and many instructions mention
locations that no instruction describes, or describe each other in a cycle. Locations may
fall halfway between whole coordinates; an answer must not.

Part 1 walks back from the SHOVEL through every instruction to the locations it could
depend on. Then it places them forward, as in a topological sort: an instruction fires as
soon as every location it needs is known, so an instruction that leads to an unknown
location, or round a cycle, never fires. A second instruction for a known location must
agree with the first. The search stops when the SHOVEL is placed. Runs in O(r) for r
instructions.

In part 2 the X is halfway to a location that no instruction describes, so following
instructions forward never reaches it. Every instruction is a linear equation, the same on
both axes: X = c, Y − X = d, 2Z − X − Y = 0. The solver reads first any instruction with at
most one unknown location, forward or worked back, and when none is left the next one
connected to the X, in breadth-first order from it. It keeps the equations in reduced row
echelon form with exact fractions: a location is fixed as soon as its row has no other
unknown, even when no single instruction places it, as around an odd ring of midpoints. An
equation that reduces to 0 = c contradicts the others. Runs in O(r · n²) for r instructions
and n locations at worst; rows stay short in practice.

Each step places one location in part 1. In part 2 it is one instruction that fixes at
least one location, and the instructions read in between are counted. In the scene every
location is a valve on the floor plan, which keeps the proportions of the coordinates. A
valve is painted by how it got its place; its pipes run from the locations of the
instructions now complete, and it rises once they are full. The location the part asks
for lights up above its valve.
