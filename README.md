# mf-aoc-2026

Advent of Code 2026 solvers in TypeScript, recorded step by step and replayed in 3D.

Each solver is a generator: it yields its intermediate steps and returns the answer. Two
hosts run the same solver code. A command line discards the steps and prints the answer; a
static website records them and replays them as a 3D scene that can be paused, rewound and
scrubbed. The website presents [Advent of Code 2026](https://adventofcode.com/2026) as the
scale model of a factory, with one area per day and one numbered door per star.

The goal is solvers whose execution can be inspected. Out of scope: benchmarking,
downloading inputs, and distributing puzzle texts or personal inputs.

![Overview of the website: a list of areas beside an isometric model of the factory, with every door open after the last star.](docs/plant.jpg)

## Requirements

- [Bun](https://bun.sh) 1.3 or later
- A browser with WebGL for the 3D scenes; without it, the day reports still work

```sh
bun install
```

## Usage

| Command | Result |
| --- | --- |
| `bun run dev` | Serves the website on a local address |
| `bun run solve <day>` | Solves a day from `input/NN.txt`, for example `input/01.txt` |
| `bun run check` | Type check and tests |
| `bun run build` | Static website in `dist/` |

`solve` prints one line per part, with the time of a single run:

```text
Part 1: <answer>  (<time> ms)
Part 2: <answer>  (<time> ms)
```

Puzzle texts and inputs are not part of this repository, as
[requested by the author](https://adventofcode.com/about) of Advent of Code. Git ignores
`input/`. The website starts from a generated sample and accepts a pasted input.

## Solutions

The table lists the solved days. Complexity refers to the solver, without recording.

| Day | Area | Approach | Complexity |
| --- | --- | --- | --- |
| [1](days/01) | Goods in | Hash map count, then sort | O(n + k log k) for n items and k distinct IDs |
| [2](days/02) | Foundry | Distance between colors in a repeating cycle; part 2 greedy on the count of each color | O(n) for n instructions |
| [3](days/03) | Press shop | One canonical edge per square, the other corners checked in a flat grid; part 2 lets the edge tilt | O(t²) for t trees |
| [4](days/04) | Robot cells | Shortest period that fits the readable stripes, each try stopping at the first clash; part 2 joins the lines | O(n · p) for n stripes and answer p |
| [5](days/05) | Paint line | Breadth-first search from 0 over the numbers on screen; part 2 caps the screen at four digits | O(v · b · d) for v numbers reached, b buttons, d digits |
| [6](days/06) | Silo farm | Breadth-first waves from the corners of the grid; part 2 places every light from two waves and tries the eight symmetries | O(V) for V lights |
| [7](days/07) | Boiler house | Walk back from the SHOVEL, then place forward as each instruction's locations become known; part 2 solves the instructions as linear equations, exact fractions in reduced row echelon form | O(r) for r instructions; part 2 O(r · n²) at worst for n locations |
| [8](days/08) | Assembly | Run the string extension until it holds the password; part 2 traces every letter back to the seed through the block it copies | O(p) for a password ending at letter p; part 2 O(m · log log p) for m letters |
| [9](days/09) | Test bench | Arc consistency between neighbouring tiles; part 2 lays the wires of one loop, ruling out early loops, with guesses and retreats | O(t) for t tiles; part 2 O(t) per guess |
| [10](days/10) | Wrapping | Breadth-first shortest path per robot, each in an area of its own; part 2 A* over the positions of all the robots, estimated by exact distances of every pair | O(c) for c cells; part 2 O(r² · a²) for the estimate, r robots in areas of a cells, then a search bounded by aʳ |
| [11](days/11) | Cold store | Run the program line by line on an arbitrary-precision accumulator; part 2 runs it backwards from the item over unions of ranges | O(n) for n instructions; part 2 O(n · r log r) for r ranges |
| [12](days/12) | Shipping | Every room built as a block, level by level, keeping only its live doorways and the distances between them; Dijkstra over the tiles of each template | O(L · k · b · t·p log(t·p)) for L levels, k rooms, t tiles per template, p live doorways per tile and b per block |

## Preview

Each solved day's run on its generated sample, paused about halfway through, with no
download needed. Select an image to read how the day is solved.

<table>
<tr>
<td width="33%"><a href="days/01"><img src="docs/days/01.jpg" alt="Day 1, Goods in. Part 2 at container 903 of 1466: stacks of containers by ID in 3D, with the least common IDs so far."></a><br><a href="days/01">1. Goods in</a></td>
<td width="33%"><a href="days/02"><img src="docs/days/02.jpg" alt="Day 2, Foundry. Part 2 at instruction 77 of 120: the waypoint ring with the distance so far, and the instructions left per colour."></a><br><a href="days/02">2. Foundry</a></td>
<td width="33%"><a href="days/03"><img src="docs/days/03.jpg" alt="Day 3, Press shop. Part 2 at tree 115 of 179: the press shop floor with the squares found so far drawn between trees, grouped by size."></a><br><a href="days/03">3. Press shop</a></td>
</tr>
<tr>
<td width="33%"><a href="days/04"><img src="docs/days/04.jpg" alt="Day 4, Robot cells. Part 2 at period 750 of 1500: the barcode wound on a print drum of 750 columns, with the clashing column turned to the front."></a><br><a href="days/04">4. Robot cells</a></td>
<td width="33%"><a href="days/05"><img src="docs/days/05.jpg" alt="Day 5, Paint line. Part 2 at number 3557 of 7114: the board of 10,000 swatches, one per four-digit number, painted by the fewest presses that reach each one."></a><br><a href="days/05">5. Paint line</a></td>
<td width="33%"><a href="days/06"><img src="docs/days/06.jpg" alt="Day 6, Silo farm. Part 1 at front 203 of 324: 41 by 41 silos with roofs painted by the waves from the corners, the third wave lit along the middle diagonal."></a><br><a href="days/06">6. Silo farm</a></td>
</tr>
<tr>
<td width="33%"><a href="days/07"><img src="docs/days/07.jpg" alt="Day 7, Boiler house. Part 2 at step 351 of 677: valves on the floor plan painted by how each location got its place, joined by the pipes of the instructions already complete."></a><br><a href="days/07">7. Boiler house</a></td>
<td width="33%"><a href="days/08"><img src="docs/days/08.jpg" alt="Day 8, Assembly. Part 2 at step 45 of 89: a tower per letter of the password on a scale of powers of ten, one floor per hop, each chain painted by the seed letter it copies, the eighth landing on d."></a><br><a href="days/08">8. Assembly</a></td>
<td width="33%"><a href="days/09"><img src="docs/days/09.jpg" alt="Day 9, Test bench. Part 2 at step 611 of 1221: the mainboard with undamaged traces in tin and the wires laid so far painted by trace, a chip on every obstruction."></a><br><a href="days/09">9. Test bench</a></td>
</tr>
<tr>
<td width="33%"><a href="days/10"><img src="docs/days/10.jpg" alt="Day 10, Wrapping. Part 2 at step 363 of 725: five regions of mazes with crystal walls in ice, trails in the paint of each region, and the two robots of the largest region halfway to their shelters."></a><br><a href="days/10">10. Wrapping</a></td>
<td width="33%"><a href="days/11"><img src="docs/days/11.jpg" alt="Day 11, Cold store. Part 2 at step 54 of 105: the aisle on a signed logarithmic scale with racks and gates of ice at the thresholds, frosted where the locations that still reach the item lie, one range wide."></a><br><a href="days/11">11. Cold store</a></td>
<td width="33%"><a href="days/12"><img src="docs/days/12.jpg" alt="Day 12, Shipping. Part 1 at step 163 of 325: the floor plan of room W at level 5, crates on solid tiles and belts on the others, the shortest ways between its three live doorways lit, and a rack of pallets for the blocks composed so far."></a><br><a href="days/12">12. Shipping</a></td>
</tr>
</table>

## Architecture

There is no backend. The command line is a Bun process that reads one file. The website is
a set of static files that runs on the browser's main thread, with hash routes and no
server rewrites.

```mermaid
flowchart LR
  accTitle: Runtime flow of a day
  accDescr: Both hosts parse raw input and run the solver generator. The command line discards the steps and prints the answer. The website records steps and answer, then a cursor selects what the report and the scene show.
  F[input/NN.txt] -->|read by the command line| P[Day.parse]
  W[Sample or pasted text] -->|read by the website| P
  P -->|typed input| G[Solver generator]
  G -->|solve: steps discarded| T[Terminal]
  G -->|record: steps kept| R[Steps and answer]
  R --> V[Reporter: live table]
  R --> S[Scene: WebGL canvas]
  C[Cursor: playback or seek] -->|whole step| V
  C -->|fractional position| S
```

The diagram reads left to right: both hosts share everything from `parse` to the solver and
differ only in what they do with the yielded steps. The website also calls `solve` once
after recording, to time the solver without the cost of storing steps.

Dependencies point one way, from the hosts to the days to the engine:

| Path | Responsibility | Depends on |
| --- | --- | --- |
| `engine/types.ts`, `engine/run.ts` | Contracts, and the two ways to run a solver | Nothing |
| `cli/solve.ts` | Command line host | `days`, `engine` |
| `engine/render.ts` | WebGL pipeline and its disposal | three.js |
| `engine/brand.ts`, `engine/random.ts` | Colors, seeded random numbers | Nothing |
| `days/NN` | Parser, solver, sample, report, scene and tests of a day | `engine`, three.js (scene only) |
| `days/index.ts` | Registry: the only list of solved days | `days/NN` |
| `site` | Website host: plant overview and day player | `days`, `engine`, three.js |

### Contracts

[`engine/types.ts`](engine/types.ts) defines the boundary between a day and its hosts.

- **`Solver`** yields steps and returns the answer. It must not mutate its input, which is
  shared between runs, and does not import rendering code.
- **`Reporter`** binds to a recorded run and describes it after any number of steps, as rows
  that the player lays out without knowing the puzzle.
- **`Scene`** mounts a `Stage` whose `frame(cursor)` draws the run at that position. The
  camera is the exception: the viewer can move it.
- **`Day`** groups these with a parser, a seeded sample and the stars earned.

### Design decisions

| Decision | Instead of | Reason | Accepted cost |
| --- | --- | --- | --- |
| Solvers are generators | Callbacks, or a second solver written for the animation | One implementation; the host decides whether to keep the steps | Generator overhead in every measured time; each solver chooses its step granularity |
| Record the whole run before playback | Checkpoints with replay, or streaming from a worker | Any step is reachable directly, with no undo logic | Memory grows with the steps; recording blocks the main thread |
| State derived from a cursor | Animations advanced frame by frame | Play, rewind and seek share one path | Scenes recompute their state from the first step on each frame |
| Scenes loaded on demand | A static import in each day | The command line does not load three.js | The player waits for the scene before its first run |
| Reports as generic rows | Custom markup per day | A new day needs no changes in the player | One layout for every day |
| Registry as the source of progress | A separate progress file | Doors, routes and the command line cannot disagree | Type parameters are erased at the registry |
| Plain DOM, no UI framework | A component framework | Two views, one runtime dependency, static output | Events, escaping and teardown are written by hand |

### Quality attributes

| Attribute | How it is achieved | How it is checked |
| --- | --- | --- |
| Determinism | Samples come from a seeded generator | Day 1 tests assert the sample answers; registry tests compare `solve` and `record` |
| Privacy | A pasted input stays in page memory; the code has no network or storage calls | Search the bundle, as shown below |
| Input safety | Report text is escaped before it reaches the DOM; parse errors leave the previous run on screen | Parser tests; the rest by review |
| Resilience | The area list and the day reports work without WebGL | By hand, with WebGL disabled in the browser |
| Accessibility | Reduced motion, keyboard access to every lit area, focus moved on navigation | By hand |
| Type safety | Strict compiler options, see [`tsconfig.json`](tsconfig.json) | `bun run check` |

The privacy check prints `0` when the bundle holds none of these calls:

```sh
bun run build
grep -cE 'fetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie' dist/*.js
```

### Player

The player shows the goal, the current phase, the live table and the measured solver time
next to the scene. Seeking moves the cursor; everything on screen follows from it. A scene
plays step k while the cursor runs from k to k + 1, and the report already describes that
step, so the two never disagree. The
[preview](#preview) shows it on every solved day.

Playback starts slowly: the first steps take a second each, so the viewer can see what a
single step does. The speed then doubles every two steps until the rest of the run fits
in about 20 seconds, whatever the number of steps. The speed depends only on the cursor,
so a replay from the start slows down again. The constants are at the top of
[`site/day.ts`](site/day.ts).

## Limitations

- The engine sets no limit on the number of steps, and nothing can be cancelled: a very
  large input blocks the tab.
- Solver time is one run on a warm engine, rounded by the browser. It is an indication, not
  a benchmark, and is not comparable with the command line.
- Pages fit one screen and never scroll, so text size follows the window and ignores the
  browser's font size setting.
- The camera of a scene has no keyboard controls.
- A lost WebGL context is not recovered.
- Scenes and pages have no automated tests.

## Development

To add a day:

1. Create `days/NN` and export a `Day`.
2. Register it in `days/index.ts`. The plant, the routes and the command line read it there.
3. Add it to the [solutions](#solutions).
4. Run `bun run check`.

Tests use made-up data, so they need no puzzle input. Each day tests its own parser, solver
and report; [`days/index.test.ts`](days/index.test.ts) checks that every registered day has
its own area, one goal per part, and a sample on which `solve` and `record` agree.

`dist/` uses relative URLs and must be served over HTTP. It includes the license notices of
the code, the fonts and three.js.

## Maintainer

[Matteo Fiameni](https://matteofiameni.com). Report problems through the repository's
issues.

Designed and directed by Matteo Fiameni. The code was developed with AI agents.

## License

[MIT](LICENSE) © 2026 Matteo Fiameni. The fonts are
[IBM Plex](https://github.com/IBM/plex), under the
[SIL Open Font License](site/fonts/OFL-LICENSE.txt). [three.js](https://threejs.org) is
under the MIT License.
