import { random } from "../../engine/random.ts";
import { COLORS } from "./solver.ts";

export function sample(): string {
  const next = random(2);
  return Array.from({ length: 120 }, () => COLORS[Math.floor(next() * COLORS.length)]).join("");
}
