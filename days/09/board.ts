import { TRACES, printTime, traceBySides, type Step } from "./solver.ts";

const OPPOSITE = [4, 8, 1, 2];

/**
 * The board as a run leaves it after any number of steps, shared by the report and the scene.
 * `sides` holds the connections of every tile as bits (north 1, east 2, south 4, west 8);
 * a tile is complete with two of them. Steps are applied in order; `seek` restarts on a rewind.
 */
export function createBoard(steps: Step[]) {
  const first = steps[0];
  const rows = first?.kind === "board" ? first.rows : [];
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const cells = height * width;
  const sides = new Int8Array(cells);
  const given = new Uint8Array(cells);
  const blocked = new Uint8Array(cells);
  /** Tiles that can hold a trace, and complete tiles by trace. */
  let open = 0;
  const counts = TRACES.map(() => 0);
  let total = 0;
  let depth = 0;
  let retreats = 0;
  let guesses = 0;
  /** Wires laid, in order, with the depth of the guesses they rest on. */
  const laid: { from: number; to: number; depth: number }[] = [];
  let applied = 0;

  const sideBetween = (from: number, to: number) => (to === from - width ? 0 : to === from + 1 ? 1 : to === from + width ? 2 : 3);
  const traceAt = (cell: number) => traceBySides(sides[cell]!);
  // Adds (sign 1) or removes (sign -1) a complete tile from the counts and the total.
  const account = (cell: number, sign: number) => {
    const trace = traceAt(cell);
    if (trace < 0) return;
    counts[trace]! += sign;
    total += sign * printTime(trace, cell, width);
  };
  const wire = (from: number, to: number, on: boolean) => {
    const side = sideBetween(from, to);
    for (const [cell, bit] of [
      [from, 1 << side],
      [to, OPPOSITE[side]!],
    ] as const) {
      account(cell, -1);
      sides[cell] = on ? sides[cell]! | bit : sides[cell]! & ~bit;
      account(cell, 1);
    }
  };

  const reset = () => {
    sides.fill(0);
    counts.fill(0);
    total = 0;
    depth = retreats = guesses = 0;
    laid.length = 0;
    open = 0;
    for (let cell = 0; cell < cells; cell++) {
      const tile = rows[Math.floor(cell / width)]![cell % width]!;
      blocked[cell] = tile === "#" ? 1 : 0;
      if (tile !== "#") open++;
      const trace = TRACES.findIndex((t) => t.tile === tile);
      given[cell] = trace >= 0 ? 1 : 0;
      if (trace >= 0) {
        sides[cell] = TRACES[trace]!.sides;
        account(cell, 1);
      }
    }
    applied = 0;
  };
  reset();

  const apply = (step: Step) => {
    if (step.kind === "deduce") {
      sides[step.cell] = TRACES[step.trace]!.sides;
      account(step.cell, 1);
    } else if (step.kind === "wire") {
      wire(step.from, step.to, true);
      laid.push(step);
      depth = step.depth;
      if (step.guess) guesses++;
    } else if (step.kind === "retreat") {
      while (laid.length > 0 && laid.at(-1)!.depth > step.depth) {
        const { from, to } = laid.pop()!;
        wire(from, to, false);
      }
      depth = step.depth;
      retreats++;
    }
  };

  return {
    rows,
    height,
    width,
    cells,
    sides,
    given,
    blocked,
    get open() {
      return open;
    },
    counts,
    get total() {
      return total;
    },
    get depth() {
      return depth;
    },
    get retreats() {
      return retreats;
    },
    get guesses() {
      return guesses;
    },
    get complete() {
      return counts.reduce((sum, count) => sum + count, 0);
    },
    traceAt,
    /** Applies the steps before `target`. */
    seek(target: number) {
      if (target < applied) reset();
      for (; applied < target; applied++) apply(steps[applied]!);
    },
  };
}

export type Board = ReturnType<typeof createBoard>;
