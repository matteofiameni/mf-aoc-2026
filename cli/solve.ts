import { resolve } from "node:path";
import { days } from "../days/index.ts";
import { solve } from "../engine/run.ts";

const number = Number(process.argv[2]);
const day = days.find((d) => d.number === number);
if (!day) {
  console.error(`Usage: bun run solve <day>\nSolved days: ${days.map((d) => d.number).join(", ")}`);
  process.exit(1);
}

const path = `input/${String(number).padStart(2, "0")}.txt`;
const file = Bun.file(resolve(import.meta.dir, "..", path));
if (!(await file.exists())) {
  console.error(`Save your puzzle input as ${path}`);
  process.exit(1);
}

try {
  const input = day.parse(await file.text());
  day.parts.forEach((part, i) => {
    const start = performance.now();
    const answer = solve(part, input);
    console.log(`Part ${i + 1}: ${answer}  (${(performance.now() - start).toFixed(2)} ms)`);
  });
} catch (cause) {
  console.error(`${path}: ${cause instanceof Error ? cause.message : cause}`);
  process.exit(1);
}
