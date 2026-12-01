/**
 * A three-digit ID reads as a short hex color, one digit per channel. Digits stop at 9,
 * so they are stretched over the full range: 630 becomes #aa5500.
 */
export function colorOf(id: number): string {
  const digits = String(id % 1000).padStart(3, "0");
  return `#${[...digits].map((d) => Math.round((Number(d) / 9) * 255).toString(16).padStart(2, "0")).join("")}`;
}
