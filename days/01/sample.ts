import { random, shuffle } from "../../engine/random.ts";

export function sample(): string {
  const next = random(1);
  const counts: [number, number][] = [[246, 16], [582, 14], [851, 12], [173, 3], [439, 2], [907, 1]];
  for (let id = 100; id < 1000; id += 4) {
    if (!counts.some(([taken]) => taken === id)) counts.push([id, 4 + Math.floor(next() * 6)]);
  }
  return shuffle(counts.flatMap(([id, n]) => Array<number>(n).fill(id)), next).join("\n");
}
