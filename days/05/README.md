# Day 5: Paint line

[Read the puzzle](https://adventofcode.com/2026/day/5)

![Part 2 at number 3557 of 7114: the board of 10,000 swatches, one per four-digit number, with the numbers reached so far painted by their fewest presses, and the screen showing 4836 after [7->8].](../../docs/days/05.jpg)

The screen starts at 0 and each button turns the number on screen into another one. The
solver goes breadth first: it presses every number of one round with every button and
keeps only the numbers it has not seen yet, so each number is reached with the fewest
presses and counted once. Numbers are `bigint`, so long appends stay exact; a sum past the
safe integers is returned as text. Runs in O(v · b · d) for v numbers reached, b buttons
and numbers of d digits.

Part 1 stops after three rounds. In part 2 a press that would need a fifth digit does
nothing, so every value stays between 0 and 9999; the search ends when a round finds no new
number, after at most 10,000 numbers.

Both parts yield one step per number reached for the first time. In the scene every number
has a swatch on a board of 100 by 100, hundreds along one side and tens and units along
the other. Each press draws an arc from the number on screen to the one it reaches, then
paints its swatch with the fewest presses that reach it: the taller and darker, the more
presses. In part 1 a number past four digits has no swatch; the report still counts it.
