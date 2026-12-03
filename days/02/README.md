# Day 2: Foundry

[Read the puzzle](https://adventofcode.com/2026/day/2)

![Part 2 at instruction 77 of 120: the waypoint ring with the distance so far, and the instructions left per colour.](../../docs/days/02.jpg)

The waypoint colors repeat in the order `roygbv`, so the distance to the next waypoint of
a color depends only on the current color: `((to − from − 1) mod 6) + 1`, from 1 to 6
steps. The solver adds these distances in one pass, without storing any waypoint.
Runs in O(n) for a program of n instructions.

Part 2 rearranges the program greedily. Only the count of each color matters: from color
c the longest move is c itself (6 steps), then c − 1 (5 steps), and so on, so each move
checks at most six counters. Runs in O(n).

In the scene the waypoints are a ring of crucibles, six rounds of colors. The robot hops
along the ring, one hop per instruction, and every crucible it stops on grows taller and
hotter. The distance walked so far is cast in the middle.
