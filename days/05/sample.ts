import { random, shuffle } from "../../engine/random.ts";

/**
 * Nine buttons like a real microwave's: two digits, two multipliers, a divider, two digit
 * swaps, octal and backspace, in a shuffled order. No two buttons are the same.
 */
export function sample(): string {
  const next = random(5);
  const digits = shuffle(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"], next);
  const factors = shuffle(["2", "3", "4", "5", "6", "7", "8", "9"], next);
  const nonzero = digits.filter((digit) => digit !== "0");
  const buttons = [
    `[${nonzero[0]}]`,
    `[${nonzero[1]}]`,
    `[*${factors[0]}]`,
    `[*${factors[1]}]`,
    `[/${factors[2]}]`,
    `[${digits[2]}->${nonzero[3]}]`,
    `[${digits[4]}->${nonzero[5]}]`,
    "[oct]",
    "[bksp]",
  ];
  return shuffle(buttons, next).join(" ");
}
