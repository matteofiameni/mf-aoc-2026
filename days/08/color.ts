/** Paint of each different letter of the seed, in the order they first appear; longer seeds repeat it. */
export const palette = ["#c9822e", "#3f9c9a", "#8f72c9", "#86a84a", "#d0583c", "#4f86c6", "#c55e94", "#b8a03a"];

/** The letters of the password, once read. */
export const found = "#e8c13a";

/** The different letters of the seed, each with its paint. */
export function lettersOf(seed: string): { letter: string; paint: string }[] {
  return [...new Set(seed)].map((letter, i) => ({ letter, paint: palette[i % palette.length]! }));
}
