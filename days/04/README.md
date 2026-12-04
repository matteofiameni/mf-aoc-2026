# Day 4: Robot cells

[Read the puzzle](https://adventofcode.com/2026/day/4)

![Part 2 at period 750 of 1500: the barcode wound on a print drum of 750 columns, with the clashing column turned to the front, and the rejected periods by round.](../../docs/days/04.jpg)

The printer repeats its program, so stripe i is printed by instruction i mod p. A program
of length p exists when the readable stripes of each remainder show one color; an
unreadable stripe `?` accepts any color. The solver tries p = 1, 2, 3 and so on, and each
try reads the barcode once, stopping at the first clash: two stripes with the same
remainder and different colors. The barcode's own length always works, so the search ends.
Runs in O(n · p) for a barcode of n stripes and an answer p; most tries stop early.

Part 1 runs the search on each line and adds the lengths. Part 2 joins the lines into one
barcode and runs the same search. A clash needs two stripes on the same instruction, so it
appears at the earliest in the second round of the program.

Both parts yield one step per period tried. In the scene the barcode is wound on a print
drum whose circumference is the period, one column per instruction. A reader ring sweeps
the drum row by row; on a clash the drum turns the two stripes to the front. When every
column agrees, the printer fills the unreadable stripes with the color of their column.
