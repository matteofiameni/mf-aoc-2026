import { random } from "../../engine/random.ts";
import { ITEM } from "./solver.ts";

/** Width the locations that reach the item keep in one piece, and the folds that split them past it. */
const WHOLE = 10n ** 10n;
const SPLITS = 12;

/**
 * A program shaped like a real input, written backwards from the item. The locations that
 * reach the item start as the item alone; every conditional instruction folds a copy of them
 * next to themselves, so they double. Up to `WHOLE` the copy touches the original and they stay
 * one range; past it a narrow gap opens between them, so the ranges double too, `SPLITS` times.
 * After most folds a plain mirror or shift brings the locations back across zero, and small
 * shifts fill in between. Run forwards, the program folds a range trillions wide down to the
 * item. The item number itself follows the folds until it falls into a gap, then swings
 * across zero at about a tenth of the width where the gaps begin, as the item of a real input does.
 */
export function sample(): string {
  const next = random(11);
  const big = (limit: bigint) => (limit * BigInt(Math.floor(next() * 2 ** 20))) >> 20n;
  const lines: string[] = [];
  const add = (x: bigint, test = "") => lines.push(`acc = acc + ${x}${test}`);
  const reflect = (x: bigint, test = "") => lines.push(`acc = ${x} - acc${test}`);

  // The span of the locations that reach the item, as they stand before the lines written so far.
  let lo = ITEM;
  let hi = ITEM;
  for (let split = 0; split < SPLITS; ) {
    const width = hi - lo + 1n;
    const gap = width < WHOLE ? 0n : width / 128n + big(width / 64n);
    if (gap > 0n) split++;
    // A copy of the span, `gap` away from it, folds onto it.
    const shift = width + gap;
    const below = next() < 0.5;
    if (next() < 0.5) {
      if (below) {
        add(shift, ` if acc < ${lo}`);
        lo -= shift;
      } else {
        add(-shift, ` if acc > ${hi}`);
        hi += shift;
      }
    } else if (below) {
      // A mirror onto the span from below: the copy runs from lo - gap - width to lo - gap - 1.
      reflect(2n * lo - 1n - gap, ` if acc < ${lo - gap}`);
      lo -= shift;
    } else {
      reflect(2n * hi + 1n + gap, ` if acc > ${hi + gap}`);
      hi += shift;
    }

    // Back across zero, give or take a quarter of the span.
    const span = hi - lo;
    if (next() < 0.7) {
      const centre = (lo + hi) / 2n + big(span / 2n) - span / 4n;
      if (next() < 0.65) {
        reflect(centre);
        [lo, hi] = [centre - hi, centre - lo];
      } else {
        add(centre);
        [lo, hi] = [lo - centre, hi - centre];
      }
    }
    for (let filler = Math.floor(next() * 2); filler > 0; filler--) {
      const x = big(2000n) - 1000n;
      add(x);
      [lo, hi] = [lo - x, hi - x];
    }
  }
  return lines.reverse().join("\n");
}
