import type { Reporter, Row } from "../../engine/types.ts";
import { createBoard } from "./board.ts";
import { paints } from "./color.ts";
import { TRACES, type Step } from "./solver.ts";

/** What each trace connects, for the table. */
const SHAPES = ["north to south", "east to west", "east to south", "south to west", "north to east", "north to west"];

const plural = (n: number, word: string, many = `${word}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? word : many}`;
const guesses = (n: number) => plural(n, "guess", "guesses");
export const microseconds = (n: number) => `${n.toLocaleString("en-US")} µs`;
/** A tile as row,column, both from 1 as the board is read. */
export const placeOf = (cell: number, width: number) => `${Math.floor(cell / width) + 1},${(cell % width) + 1}`;

export const reporter: Reporter<Step> = (steps, part) => {
  const board = createBoard(steps);
  const { width } = board;
  const deductions = steps.filter((step) => step.kind === "deduce").length;
  board.seek(0);
  const start = board.complete;

  return (target) => {
    board.seek(target);
    const latest = steps[target - 1];
    const done = target === steps.length && steps.length > 0;
    const traceOfLatest = latest?.kind === "deduce" ? latest.trace : latest?.kind === "wire" ? board.traceAt(latest.to) : -1;

    const rows: Row[] = TRACES.map(({ tile }, trace) => ({
      label: `${tile}  ${SHAPES[trace]}`,
      value: board.counts[trace]!,
      share: board.open > 0 ? board.counts[trace]! / board.open : 0,
      color: paints[trace]!,
      selected: !done && trace === traceOfLatest,
    }));
    rows.push({ label: "Print time so far", value: microseconds(board.total) });
    if (part === 1) {
      rows.push({ label: "Guesses standing", value: board.depth }, { label: "Guesses taken back", value: board.retreats });
    }

    let phase: string;
    let detail: string;
    if (!latest || latest.kind === "board") {
      phase = `${plural(board.open, "tile")} for traces, ${plural(start, "trace")} undamaged`;
      detail = part === 0 ? "A damaged tile keeps the traces its four neighbours still allow" : "Every trace must join one closed loop";
    } else if (latest.kind === "deduce") {
      phase = `Tile ${placeOf(latest.cell, width)} can only be ${TRACES[latest.trace]!.tile}`;
      detail = `Every other trace disagrees with a neighbour`;
    } else if (latest.kind === "wire") {
      phase = `${latest.guess ? "Guess" : "Wire"}: tile ${placeOf(latest.from, width)} to ${placeOf(latest.to, width)}`;
      detail = latest.guess
        ? `Laid on trial, ${guesses(latest.depth)} deep`
        : latest.depth > 0
          ? `Forced, if the ${guesses(latest.depth)} standing hold`
          : "Forced: a tile has no other way to take two wires";
    } else {
      phase = `Contradiction: back to ${guesses(latest.depth)} standing`;
      detail = "The last guess leaves a tile without two wires, or closes a loop too early";
    }
    if (done) {
      phase = part === 0 ? `${plural(board.complete, "trace")} known: ${microseconds(board.total)}` : `One loop through ${plural(board.complete, "trace")}: ${microseconds(board.total)}`;
      detail =
        part === 0
          ? `${plural(board.open - board.complete, "damaged tile")} could still be more than one trace`
          : `${guesses(board.guesses)} laid on trial, ${plural(board.retreats, "retreat")}`;
    }

    return {
      progress:
        part === 0
          ? { label: "Deduced", value: `${board.complete - start} / ${deductions}` }
          : { label: "Complete tiles", value: `${board.complete} / ${board.open}` },
      phase,
      detail,
      heading: part === 0 ? "Traces known, by shape" : "Traces of the loop, by shape",
      rows,
    };
  };
};
