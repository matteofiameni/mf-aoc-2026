import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { LEVELS, ROOT, across, compose, mundane, parse, part1, type Input, type Summary } from "./solver.ts";

// The example of the puzzle.
const room = (name: string, template: string, maze: string) => `Room "${name}":\n\n${template.split(" ").join("\n")}\n\n${maze.split(" ").join("\n")}`;
const example = [
  room("T", "92tt9 2929t TTt2T ttt29 99t9t", "##.## ##..# ..#.. #...# ##.##"),
  room("t", "t9tt9 9t2tt t9t9t tt22t 9tt29", "##.## ##..# ..#.. #..## ##.##"),
  room("9", "92229 ttt9t t2ttt t9t29 9tt9t", "##.## ###.# ..#.. #.### ##.##"),
  room("2", "92299 222t2 222t2 9t222 29229", "##.## #..## ..#.. ##..# ##.##"),
].join("\n\n");

/** The root built as a block at a given level, and its shortest way across. */
function crossing({ rooms }: Input, levels: number): number | undefined {
  let below = new Map<string, Summary>(rooms.map((r) => [r.name, mundane(r)]));
  for (let level = 1; level < levels; level++) below = new Map(rooms.map((r) => [r.name, compose(r.template, below).summary]));
  const made = compose(rooms.find((r) => r.name === ROOT)!.template, below);
  return across(made.summary, made.routes)?.steps;
}

/** The map of walls and floors after `expansions` expansions, drawn in full. */
function draw({ rooms }: Input, expansions: number): string[] {
  const byName = new Map(rooms.map((r) => [r.name, r]));
  let names = byName.get(ROOT)!.template;
  for (let e = 0; e < expansions; e++) {
    const n = rooms[0]!.template.length;
    names = names.flatMap((row) => Array.from({ length: n }, (_, r) => [...row].map((name) => byName.get(name)!.template[r]).join("")));
  }
  const m = rooms[0]!.maze.length;
  return names.flatMap((row) => Array.from({ length: m }, (_, r) => [...row].map((name) => byName.get(name)!.maze[r]).join("")));
}

/** Breadth-first search from every empty cell of the leftmost column to the rightmost. */
function brute(map: string[]): number {
  const w = map.length;
  const dist = new Int32Array(w * w).fill(-1);
  const queue: number[] = [];
  for (let r = 0; r < w; r++) {
    if (map[r]![0] !== ".") continue;
    dist[r * w] = 0;
    queue.push(r * w);
  }
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head]!;
    const [y, x] = [Math.floor(u / w), u % w];
    if (x === w - 1) return dist[u]!;
    for (const [dy, dx] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
      const [Y, X] = [y + dy, x + dx];
      if (Y < 0 || X < 0 || Y >= w || X >= w || map[Y]![X] !== "." || dist[Y * w + X]! >= 0) continue;
      dist[Y * w + X] = dist[u]! + 1;
      queue.push(Y * w + X);
    }
  }
  return -1;
}

test("reads the rooms and rejects what is not one", () => {
  const { rooms } = parse(example);
  expect(rooms.map((r) => r.name)).toEqual(["T", "t", "9", "2"]);
  expect(rooms[0]!.template[2]).toBe("TTt2T");
  expect(rooms[3]!.maze[1]).toBe("#..##");
  expect(() => parse("\n")).toThrow("there are no rooms");
  expect(() => parse(room("t", "t", "."))).toThrow('there is no room "T"');
  expect(() => parse(room("T", "Tx", "##.## ##..# ..#.. #...# ##.##"))).toThrow('the template of room "T" is not square');
  expect(() => parse(room("T", "X", "."))).toThrow('room "T" deploys an unknown room "X"');
  expect(() => parse(room("T", "T", "##.## ..... ..#.. #...# ##.##"))).toThrow('room "T" has 2 openings on its left wall, not one');
});

test("crosses the example as the puzzle does", () => {
  const input = parse(example);
  // Room T deployed at once: the 25 × 25 map of the puzzle.
  expect(crossing(input, 1)).toBe(40);
  expect(brute(draw(input, 0))).toBe(40);
  const { steps, answer } = record(part1, input);
  expect(answer).toBe(19472200);
  expect(steps.length).toBe(4 * LEVELS + 1);
  const last = steps.at(-1)!;
  expect([last.kind, last.size]).toEqual(["cross", 9765625]);
});

test("agrees with a search of the whole map", () => {
  const input = parse(example);
  for (const expansions of [1, 2]) expect(crossing(input, expansions + 1)).toBe(brute(draw(input, expansions)));
  // A sample block of 361 cells a side, and one of 6,859.
  const generated = parse(sample());
  expect(crossing(generated, 1)).toBe(brute(draw(generated, 0)));
  expect(crossing(generated, 2)).toBe(brute(draw(generated, 1)));
});

test("keeps the distances inside a room", () => {
  const [, t] = parse(example).rooms;
  // Room t joins its left doorway to its bottom one and its right to its top.
  const { ports, dist } = mundane(t!);
  expect(ports.map((p) => p.side)).toEqual([0, 1, 2, 3]);
  expect(dist[0]![3]).toBe(4);
  expect(dist[1]![2]).toBe(4);
  expect(dist[0]![1]).toBe(Infinity);
});

test("generates a schematic shaped like a real input", () => {
  const raw = sample();
  expect(sample()).toBe(raw);
  const input = parse(raw);
  expect(input.rooms.length).toBe(36);
  expect(input.rooms.every((r) => r.template.length === 19 && r.maze.length === 19)).toBe(true);
  const { steps, answer } = record(part1, input);
  // Every block keeps the doorways of its room, at most four.
  expect(Math.max(...steps.map((step) => step.ports.length))).toBeLessThanOrEqual(4);
  expect(Number.isSafeInteger(answer)).toBe(true);
  expect(answer as number).toBeGreaterThan(1e13);
});

test("reports the blocks level by level", () => {
  const { steps } = record(part1, parse(example));
  const report = reporter(steps, 0);
  expect(report(0).progress).toEqual({ label: "Blocks", value: "0 / 36" });
  expect(report(0).phase).toBe("4 rooms, 9 levels of blocks");
  expect(report(1).phase).toBe('Level 1 of 9: room "T"');
  expect(report(1).rows[0]).toEqual({ label: "Side", value: "25 cells" });
  expect(report(1).rows.find((row) => row.label === "Left ↔ right")!.value).toBe("40");
  const end = report(steps.length);
  expect(end.phase).toBe("19,472,200 steps from the leftmost column to the rightmost");
  expect(end.progress.value).toBe("36 / 36");
  expect(solve(part1, parse(example))).toBe(19472200);
});
