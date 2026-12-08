import type { Reporter, Row } from "../../engine/types.ts";
import { lettersOf } from "./color.ts";
import type { Step } from "./solver.ts";

/** Rows of the table; any further letters of a long seed share the last one. */
const ROWS = 8;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** A 1-based position as the puzzle writes it, with thousands separated. */
export const ordinal = (position: number) => (position + 1).toLocaleString("en-US");

/** The rows of `letters`, grouped past ROWS. */
function grouped(letters: { letter: string; paint: string }[]) {
  if (letters.length <= ROWS) return letters.map(({ letter, paint }) => ({ label: `Letter ${letter}`, letters: [letter], paint }));
  const head = letters.slice(0, ROWS - 1).map(({ letter, paint }) => ({ label: `Letter ${letter}`, letters: [letter], paint }));
  return [...head, { label: "Other seed letters", letters: letters.slice(ROWS - 1).map(({ letter }) => letter), paint: "#81888c" }];
}

export const reporter: Reporter<Step> = (steps, part) => {
  const seed = steps[0]?.seed ?? "";
  const groups = grouped(lettersOf(seed));
  const groupOf = new Map(groups.flatMap((group, i) => group.letters.map((letter) => [letter, i] as const)));
  const last = steps.at(-1);
  const length = part === 0 ? (last?.kind === "read" ? last.password.length : 0) : new Set(steps.map((step) => (step.kind === "hop" ? step.index : -1))).size;

  let counts = groups.map(() => 0);
  let size = seed.length;
  let password = "";
  let applied = 0;
  const reset = () => {
    counts = groups.map(() => 0);
    if (part === 0) for (const letter of seed) counts[groupOf.get(letter)!]!++;
    size = seed.length;
    password = "";
    applied = 0;
  };
  reset();

  return (step) => {
    if (step < applied) reset();
    for (; applied < step; applied++) {
      const current = steps[applied]!;
      if (current.kind === "extend") {
        for (const letter of current.letters) counts[groupOf.get(letter)!]!++;
        size = current.size;
      } else if (current.kind === "read") {
        password = current.password;
      } else if (current.letter !== undefined) {
        counts[groupOf.get(current.letter)!]!++;
        password += current.letter;
      }
    }

    const latest = steps[step - 1];
    const done = step === steps.length && steps.length > 0;
    const total = part === 0 ? size : length;
    const rows: Row[] = groups.map(({ label, letters, paint }, i) => ({
      label,
      value: counts[i]!,
      share: total > 0 ? counts[i]! / total : 0,
      color: paint,
      selected:
        !done &&
        latest !== undefined &&
        ((latest.kind === "extend" && [...latest.letters].some((letter) => letters.includes(letter))) ||
          (latest.kind === "hop" && latest.letter !== undefined && letters.includes(latest.letter))),
    }));
    if (part === 1) rows.push({ label: "Password so far", value: password.length > 0 ? password : "…" });

    let phase: string;
    let detail: string;
    let progress: { label: string; value: string };
    if (part === 0) {
      const first = steps[0];
      const needed = first?.kind === "extend" ? first.needed : size;
      progress = { label: "Letters", value: `${size.toLocaleString("en-US")} / ${needed.toLocaleString("en-US")}` };
      if (!latest) {
        phase = `The seed ${seed} has ${plural(seed.length, "letter")}`;
        detail = `The string needs ${needed.toLocaleString("en-US")} to hold the password`;
      } else if (latest.kind === "extend") {
        phase = `Step ${latest.n} copies ${plural(latest.n, "letter")} from letter ${latest.n}, reversed: ${latest.letters}`;
        detail = `The string is ${plural(latest.size, "letter")} long`;
      } else if (latest.kind === "read") {
        phase = `The password is ${latest.password}`;
        detail = `${plural(latest.password.length, "letter")} from letter ${ordinal(latest.from)}`;
      } else {
        phase = "";
        detail = "";
      }
    } else {
      progress = { label: "Letters", value: `${password.length} / ${length}` };
      if (!latest || latest.kind !== "hop") {
        phase = `${plural(length, "letter")} to trace back to the seed`;
        detail = "Each lies a hundred trillion letters past the password of part 1";
      } else {
        phase =
          latest.letter !== undefined
            ? `Letter ${latest.index + 1} of the password is ${latest.letter}, letter ${latest.source + 1} of the seed`
            : `Letter ${latest.index + 1} of the password copies letter ${ordinal(latest.source)}`;
        detail = `Letter ${ordinal(latest.position)} lies in the block of step ${latest.block.toLocaleString("en-US")}`;
      }
      if (done) phase = `The password is ${password}`;
    }

    return {
      progress,
      phase,
      detail,
      heading: part === 0 ? `Letters in the string, by letter of the seed` : `Letters of the password, by letter of the seed`,
      rows,
    };
  };
};
