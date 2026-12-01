import type { Answer, Solver } from "./types.ts";

export function solve<I, S>(solver: Solver<I, S>, input: I): Answer {
  const run = solver(input);
  let next = run.next();
  while (!next.done) next = run.next();
  return next.value;
}

export function record<I, S>(solver: Solver<I, S>, input: I): { steps: S[]; answer: Answer } {
  const steps: S[] = [];
  const run = solver(input);
  let next = run.next();
  while (!next.done) {
    steps.push(next.value);
    next = run.next();
  }
  return { steps, answer: next.value };
}
