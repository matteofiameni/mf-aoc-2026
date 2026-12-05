import type { Answer, Solver } from "../../engine/types.ts";

/** Presses allowed in part 1, and the largest value the screen shows in part 2: four digits. */
export const PRESSES = 3;
export const LIMIT = 9999n;

export type Button =
  | { kind: "append"; digits: string }
  | { kind: "multiply"; factor: bigint }
  | { kind: "divide"; divisor: bigint }
  | { kind: "replace"; from: string; to: string }
  | { kind: "oct" }
  | { kind: "bksp" };

/**
 * One step per number reached for the first time, in order of presses. `from` is the number
 * on screen before the press and `button` the index of the button pressed in `labels`, an
 * array shared by every step; `total` is the sum of the distinct numbers reached so far.
 */
export type Step = {
  type: "reach";
  labels: string[];
  value: bigint;
  from: bigint;
  button: number;
  presses: number;
  total: bigint;
};

export type Input = { buttons: Button[]; labels: string[] };

/** Buttons in square brackets, separated by spaces or line breaks. */
export function parse(raw: string): Input {
  const labels = raw.split(/\s+/).filter((token) => token.length > 0);
  if (labels.length === 0) throw new Error("no buttons");
  const buttons = labels.map((label, index): Button => {
    const inner = /^\[(.+)\]$/.exec(label)?.[1] ?? "";
    let match: RegExpExecArray | null;
    if (/^\d+$/.test(inner)) return { kind: "append", digits: inner };
    if ((match = /^\*(\d+)$/.exec(inner))) return { kind: "multiply", factor: BigInt(match[1]!) };
    if ((match = /^\/(\d+)$/.exec(inner))) {
      if (BigInt(match[1]!) === 0n) throw new Error(`button ${index + 1}: "${label}" divides by zero`);
      return { kind: "divide", divisor: BigInt(match[1]!) };
    }
    if ((match = /^(\d+)->(\d+)$/.exec(inner))) return { kind: "replace", from: match[1]!, to: match[2]! };
    if (inner === "oct") return { kind: "oct" };
    if (inner === "bksp") return { kind: "bksp" };
    throw new Error(`button ${index + 1}: "${label}" is not a button`);
  });
  return { buttons, labels };
}

/** The value on screen after a press, before any limit of the screen. */
export function press(value: bigint, button: Button): bigint {
  switch (button.kind) {
    case "append":
      return BigInt(value === 0n ? button.digits : `${value}${button.digits}`);
    case "multiply":
      return value * button.factor;
    case "divide":
      return value / button.divisor;
    case "replace":
      return BigInt(String(value).replaceAll(button.from, button.to));
    case "oct":
      return BigInt(value.toString(8));
    case "bksp":
      return value < 10n ? 0n : value / 10n;
  }
}

/**
 * Breadth first from 0: every number of one round of presses is pressed with every button,
 * so each number is reached with the fewest presses. A press past `limit` does nothing, so
 * it reaches no new number.
 */
function* explore({ buttons, labels }: Input, presses: number, limit: bigint | null): Generator<Step, Answer, void> {
  const seen = new Set<bigint>([0n]);
  let round = [0n];
  let total = 0n;
  for (let count = 1; count <= presses && round.length > 0; count++) {
    const next: bigint[] = [];
    for (const from of round) {
      for (const [button, kind] of buttons.entries()) {
        const value = press(from, kind);
        if ((limit !== null && value > limit) || seen.has(value)) continue;
        seen.add(value);
        next.push(value);
        total += value;
        yield { type: "reach", labels, value, from, button, presses: count, total };
      }
    }
    round = next;
  }
  return total <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total) : String(total);
}

export const part1: Solver<Input, Step> = function* (input) {
  return yield* explore(input, PRESSES, null);
};

/** Any number of presses: the screen keeps every value within four digits, so the search ends. */
export const part2: Solver<Input, Step> = function* (input) {
  return yield* explore(input, Infinity, LIMIT);
};
