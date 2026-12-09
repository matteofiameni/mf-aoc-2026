import { expect, test } from "bun:test";
import { record, solve } from "../../engine/run.ts";
import { createBoard } from "./board.ts";
import { reporter } from "./report.ts";
import { sample } from "./sample.ts";
import { TRACES, loops, parse, part1, part2, printTime } from "./solver.ts";

// The examples of the puzzle.
const small = ["...#..", "......", "F...F.", "L..7..", "......", "...#.."].join("\n");
const tiny = ["F-7", "|#|", "L-J"].join("\n");
const large = [
  "..........",
  ".|.F..|...",
  "..|....-..",
  "...L.F-..J",
  "L...#...-.",
  ".....-...|",
  "..7#L..|..",
  "|.........",
  "..||..-.-.",
  "..........",
].join("\n");

/** The board as a run leaves it, with "." on the tiles still incomplete. */
function drawn(steps: Parameters<typeof createBoard>[0]) {
  const board = createBoard(steps);
  board.seek(steps.length);
  return board.rows.map((row, r) =>
    [...row]
      .map((tile, c) => {
        if (tile === "#") return tile;
        const trace = board.traceAt(r * board.width + c);
        return trace >= 0 ? TRACES[trace]!.tile : ".";
      })
      .join(""),
  );
}

test("reads a board and rejects what is not one", () => {
  expect(parse(`${tiny}\n`)).toEqual({ rows: ["F-7", "|#|", "L-J"], height: 3, width: 3 });
  expect(() => parse("")).toThrow("the board is empty");
  expect(() => parse("F-7\n|#\nL-J")).toThrow("row 2 has 2 tiles, not 3");
  expect(() => parse("F-7\n|S|\nL-J")).toThrow('"S" in row 2 is not a tile');
});

test("weighs a trace by its position", () => {
  // The puzzle's J in the bottom-right corner of a board 26 tall and 3 wide.
  expect(printTime(5, 25 * 3 + 2, 3)).toBe(26338);
});

test("deduces the traces of the examples as the puzzle shows", () => {
  const first = record(part1, parse(small));
  expect(first.answer).toBe(290521);
  expect(drawn(first.steps)).toEqual(["F-7#F7", "L.....", "F..JF.", "L..7..", "F.....", "L-J#LJ"]);
  expect(solve(part1, parse(tiny))).toBe(50104);
  const third = record(part1, parse(large));
  expect(third.answer).toBe(1853455);
  expect(drawn(third.steps)).toEqual([
    "F7F-.....7",
    "|||F..|L..",
    "..||FJL-..",
    "...LJF-..J",
    "L..7#L..-7",
    "F..JF-.F7|",
    "|F7#L..|||",
    "|||F...JLJ",
    "||||..---7",
    "LJLJL----J",
  ]);
});

test("closes the loop of the examples as the puzzle shows", () => {
  const first = record(part2, parse(small));
  expect(first.answer).toBe(662985);
  expect(drawn(first.steps)).toEqual(["F-7#F7", "L7|FJ|", "FJLJFJ", "L7F7L7", "FJ|L7|", "L-J#LJ"]);
  const third = record(part2, parse(large));
  expect(third.answer).toBe(2663193);
  expect(drawn(third.steps)).toEqual([
    "F7F-7F7F-7",
    "|||FJ||L7|",
    "||||FJL-J|",
    "|LJLJF---J",
    "L--7#L---7",
    "F--JF-7F7|",
    "|F7#L7||||",
    "|||F7|LJLJ",
    "|||||L---7",
    "LJLJL----J",
  ]);
  // The larger example needs a guess, and one of them is taken back.
  expect(third.steps.some((step) => step.kind === "wire" && step.guess)).toBe(true);
  expect(third.steps.some((step) => step.kind === "retreat")).toBe(true);
});

test("finds no loop where the traces cannot form one", () => {
  // Two loops already closed, and a trace pointing off the board.
  expect(() => solve(part2, parse("F7F7\nLJLJ"))).toThrow("the traces cannot form a single loop");
  expect(() => solve(part2, parse("-..\n...\n..."))).toThrow("the traces cannot form a single loop");
  expect(() => solve(part1, parse("|"))).toThrow("no trace fits at row 1, column 1");
});

test("generates a board with exactly one loop", () => {
  const input = parse(sample());
  const run = loops(input, 2);
  let next = run.next();
  while (!next.done) next = run.next();
  expect(next.value.length).toBe(1);
  expect(input.rows.join("").includes("#")).toBe(true);
});

test("reports the traces known and the print time", () => {
  const { steps, answer } = record(part2, parse(large));
  const report = reporter(steps, 1);
  expect(report(0).progress).toEqual({ label: "Complete tiles", value: "21 / 98" });
  const end = report(steps.length);
  expect(end.progress.value).toBe("98 / 98");
  expect(end.rows.find((row) => row.label === "Print time so far")!.value).toBe(`${Number(answer).toLocaleString("en-US")} µs`);
  // Seeking back replays from the start.
  expect(report(0).progress.value).toBe("21 / 98");
});
