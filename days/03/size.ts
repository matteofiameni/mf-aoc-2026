/** Size classes of a square, by the length of its side. Each bound is three times the last. */
export const sizes = [
  { name: "side up to 3", paint: "#e8c13a", limit: 3 },
  { name: "side 3 to 9", paint: "#e07b28", limit: 9 },
  { name: "side 9 to 27", paint: "#c8402e", limit: 27 },
  { name: "side over 27", paint: "#8a4fb8", limit: Infinity },
];

/** Index in `sizes` of a square whose edge is (dr, dc); compares squared lengths, so tilted sides stay exact. */
export function sizeOf(dr: number, dc: number): number {
  const squared = dr * dr + dc * dc;
  return sizes.findIndex(({ limit }) => squared <= limit * limit);
}
