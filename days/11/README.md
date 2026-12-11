# Day 11: Cold store

[Read the puzzle](https://adventofcode.com/2026/day/11)

![Part 2 at step 54 of 105: the cold store aisle on a signed logarithmic scale, racks across it with gates of ice at their thresholds, and the frost of the 16,777,216 locations that still reach the item, one range wide, before line 52.](../../docs/days/11.jpg)

The software is a list of instructions on a single register, the accumulator. An instruction
either adds a constant, `acc = acc + X`, or subtracts the accumulator from one,
`acc = X - acc`: a mirror around X / 2. Either may carry a condition, `if acc < Y` or
`if acc > Y`, a strict comparison that decides whether the line runs. Every line runs once,
from top to bottom.

Part 1 starts the accumulator at the item number, 2026, and runs the program; the value left
is the location. The values reach a hundred trillion, past the integers a double holds
exactly, so the accumulator is a `bigint` throughout. The run is O(n) for n instructions.

Part 2 counts every location, of any integer, that the program turns into the item. It runs
the program backwards from the item, keeping the locations as a union of ranges. On either
side of its threshold an instruction is a shift or a mirror, one to one, so the values before
a line that lead into a range are the range moved back where the condition holds and the range
itself where it does not. A single value therefore has finitely many locations, every range
stays bounded, and the sizes of the ranges add up to the answer. Ranges that overlap or touch
are joined after each line. The run is O(n · r log r) for r ranges, at most twice as many
after each conditional line.

Each step of part 1 is one line, run or skipped; each step of part 2 is one line undone, from
the item up. The width of the aisle is the accumulator on a signed logarithmic scale, so that
2026 and a hundred trillion share it, with a mark at every power of ten. Each line is a rack
across the aisle: a condition is a gate of ice at its threshold, with frost on the side it
lets through, and a mirror has its pivot marked. In part 1 the crate of the accumulator slides
for an addition, hops across for a mirror and goes straight on where a condition skips the
line, leaving a trail. In part 2 a front walks back up the aisle, and the floor frosts over
where the locations that still reach the item lie, brighter where they fill the slice of the
scale. Both parts pull back over the whole aisle for the finale.

The sample has the shape of a real input and is written backwards from the item. Each
conditional line folds a copy of the locations next to them, so they double. Up to ten billion
wide the copy touches the original and they stay one range; past that a narrow gap opens and
the ranges double too, twelve times. Mirrors and shifts bring the locations back across zero
between folds. Run forwards, the item number follows the folds until it falls into a gap,
then swings across zero at about a billion, as the item of a real input does.
