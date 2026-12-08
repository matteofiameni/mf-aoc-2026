# Day 8: Assembly

[Read the puzzle](https://adventofcode.com/2026/day/8)

![Part 2 at step 45 of 89: a tower per letter of the password on a scale of powers of ten, one floor per hop, each chain painted by the seed letter it copies, the eighth landing on d in front.](../../docs/days/08.jpg)

Step n of the algorithm copies the n letters that start at letter n to the end of the
string, in reverse order. After n steps the string is the seed plus n(n + 1)/2 letters, so
the block of step n covers the positions from L + (n − 1)n/2 to L + n(n + 1)/2 − 1 for a
seed of L letters. A seed needs at least two letters: with one, step 2 reads past the end.

Part 1 runs the algorithm until the string reaches the last letter of the password, then
reads it. Runs in O(p) for a password ending at letter p, in about √(2p) steps.

Part 2 adds 100,000,000,000,000 to the start, so the string would hold about 10¹⁴ letters.
Every letter of a block copies a letter earlier on: the k-th letter of the block of step n
is the letter at 2n − 2 − k (0-based). The solver finds the block of a position with a
square root, corrected for rounding, and hops to the letter it copies until it lands in the
seed. A hop from block n lands near 2n, where the blocks are about √(4n) long, so the
position falls from 10¹⁴ to about 10⁷·⁴ in one hop and reaches the seed in a few more. Runs
in O(m · log log p) for m letters of the password.

Each step of part 1 is one step of the algorithm, and a last one reads the password. On the
assembly floor the string is a triangle with one row per step, and every new row is
assembled from the tiles it copies, flying in on arcs. Each step of part 2 is one hop: a
tower per letter of the password, with a floor at every position it passes through, on a
scale of powers of ten. A hop takes about the square root of the position, so each floor
sits at about half the height of the one above. Neighbouring letters share their first
floors, since their positions differ by one. When a letter lands on the seed, its whole
chain takes the paint of the seed letter it copies. The camera turns only a little, so the
towers and the rows of the triangle never stand edge on.
