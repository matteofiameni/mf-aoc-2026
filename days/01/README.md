# Day 1: Goods in

[Read the puzzle](https://adventofcode.com/2026/day/1)

![Part 2 at container 903 of 1466: stacks of containers by ID in 3D, with the least common IDs so far.](../../docs/days/01.jpg)

Count every ID in a hash map, rank the totals and multiply the first three IDs:
most common first for part 1, least common first for part 2.
Runs in O(n + k log k) for n containers and k distinct IDs. A tie for third place
has no single answer, so it is reported as an error.

In the scene each ID owns a plot in a container yard, and every container read drops
onto its stack. At the end the selected stacks become beacons while the rest sinks.
A container takes its color from its ID, one digit per channel, so equal IDs always
match.
