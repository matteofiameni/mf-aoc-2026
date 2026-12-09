# Day 9: Test bench

[Read the puzzle](https://adventofcode.com/2026/day/9)

![Part 2 at step 611 of 1221: the mainboard on the test bench, undamaged traces in tin, the wires laid so far painted by the trace of their tile, and a chip on every obstruction.](../../docs/days/09.jpg)

Every tile that is not an obstruction holds one of six traces, each connecting two of its
sides. Two neighbours must agree: a side connects exactly when the side facing it connects.
The edge of the board and the obstructions take no connection.

Part 1 is arc consistency. Each damaged tile keeps the set of traces it could still be; a
trace is dropped as soon as one of its sides disagrees with every trace left to the
neighbour on that side, and the neighbours of a tile that lost a trace are checked again. A
tile left with one trace is deduced, and its print time is the base time of the trace times
1 + row + 1000 × column. A tile is checked again only when a neighbour loses a trace, and a
neighbour can lose at most five, so the run is O(t) for t tiles.

Part 2 works on the wires between neighbours: every tile takes exactly two, so a tile with
two laid rules out its others, and a tile with only two left lays them. Every open path
knows its other end; a wire that would join the two ends of one path is ruled out, since it
would close a loop before every tile is on it. When propagation stalls, the search guesses
a wire at the end of a path, first laid and then ruled out, copying the state for each
trial and retreating from a contradiction. Propagation is O(t) per trial; the number of
guesses depends on the board.

Each step of part 1 is one deduced tile, raised on the board in the paint of its trace.
Each step of part 2 is one wire, grown from tile to tile; a guess glows yellow, and a
retreat fades in red the wires it takes back. Undamaged traces are tin, so what the solver
added stands out. At the end a pulse runs once around the loop.

The sample is a board of 32 by 32. Blocks of 2 by 2 start as small loops, a random spanning
tree over the blocks joins them into one, and shortcuts across U turns take pairs of tiles
out as obstructions. About two thirds of the traces are then damaged, as in a real board,
and damaged tiles are restored where a second loop would fit, until the loop is unique.
