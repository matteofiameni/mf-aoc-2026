import { random, shuffle } from "../../engine/random.ts";
import { BARREL, SHOVEL, type Point } from "./solver.ts";

/** Locations that instructions describe, as in a real document. */
const PLACED = 500;
/** Span of the coordinates, as in a real document. */
const ORIGIN: Point = [9500, 15800];
const SPAN = 5000;
const REACH = 340;
/** Hidden locations round the ring that fixes the X; an odd count, or the ring fixes nothing. */
const RING = 7;

/**
 * Every location has a true place, and every instruction agrees with it. Locations are built
 * one at a time, each described from earlier ones; some get a second instruction, many a
 * decoy that mentions a hidden location no instruction describes. The shovel sits off the
 * location with the longest chain behind it.
 *
 * The X is halfway between a location and the first of a ring of hidden locations. Each
 * neighbouring pair of the ring has a described location halfway between them: no single
 * instruction places a hidden one, but around an odd ring the midpoints fix them all.
 */
export function sample(): string {
  const next = random(7);
  const pick = (count: number) => Math.floor(next() * count);
  const signed = (value: number) => (value < 0 ? `${value}` : `+${value}`);
  const offset = () => [pick(2 * REACH + 1) - REACH, pick(2 * REACH + 1) - REACH] as Point;
  const anywhere = (): Point => [ORIGIN[0] + pick(SPAN), ORIGIN[1] + pick(SPAN)];

  const used = new Set([SHOVEL, BARREL]);
  const fresh = () => {
    for (;;) {
      const name = Array.from({ length: 1 + pick(6) }, () => String.fromCharCode(65 + pick(26))).join("");
      if (!used.has(name)) {
        used.add(name);
        return name;
      }
    }
  };
  const names = Array.from({ length: PLACED }, fresh);
  const at: Point[] = [];
  const depth: number[] = [];
  const lines: string[] = [];
  const shift = (name: string, by: Point, from: string) => `${name} is ${signed(by[0])},${signed(by[1])} from ${from}`;

  const describe = (name: string, i: number): { line: string; depth: number } | undefined => {
    const roll = next();
    if (i < 12 || roll < 0.14) {
      at[i] = anywhere();
      return { line: `${name} is at ${at[i].join(",")}`, depth: 0 };
    }
    if (roll < 0.55) {
      const from = pick(i);
      const by = offset();
      at[i] = [at[from]![0] + by[0], at[from]![1] + by[1]];
      return { line: shift(name, by, names[from]!), depth: depth[from]! + 1 };
    }
    // Halfway between two earlier locations whose sums are even on both axes.
    for (let tries = 0; tries < 40; tries++) {
      const a = pick(i);
      const b = pick(i);
      const [x1, y1] = at[a]!;
      const [x2, y2] = at[b]!;
      if (a === b || (x1 + x2) % 2 !== 0 || (y1 + y2) % 2 !== 0) continue;
      at[i] = [(x1 + x2) / 2, (y1 + y2) / 2];
      return { line: `${name} is between ${names[a]} and ${names[b]}`, depth: Math.max(depth[a]!, depth[b]!) + 1 };
    }
    return undefined;
  };

  names.forEach((name, i) => {
    let described = describe(name, i);
    while (!described) described = describe(name, i);
    lines.push(described.line);
    depth[i] = described.depth;
    const [x, y] = at[i]!;

    // A second instruction that agrees: an offset from an earlier location close enough.
    if (i > 0 && next() < 0.3) {
      const from = pick(i);
      const by: Point = [x - at[from]![0], y - at[from]![1]];
      if (Math.abs(by[0]) <= REACH * 2 && Math.abs(by[1]) <= REACH * 2) lines.push(shift(name, by, names[from]!));
    }
    // A decoy that mentions a hidden location, placed where the decoy holds.
    if (next() < 0.35) {
      const hidden = fresh();
      if (next() < 0.5) lines.push(shift(name, offset(), hidden));
      else lines.push(`${name} is between ${hidden} and ${names[pick(PLACED)]}`);
    }
  });

  const deepest = depth.indexOf(Math.max(...depth));
  lines.push(shift(SHOVEL, offset(), names[deepest]!));
  lines.push(`${SHOVEL} is between ${fresh()} and ${names[pick(PLACED)]}`);

  // The ring: hidden places of the same parity as the X's anchor, so every midpoint is whole.
  const anchor = pick(PLACED);
  const [ax, ay] = at[anchor]!;
  const ring = Array.from({ length: RING }, () => {
    const [x, y] = anywhere();
    return { name: fresh(), at: [x - ((x - ax) & 1), y - ((y - ay) & 1)] as Point };
  });
  ring.forEach(({ name, at: [x1, y1] }, i) => {
    const { name: other, at: [x2, y2] } = ring[(i + 1) % RING]!;
    const middle = fresh();
    lines.push(`${middle} is at ${(x1 + x2) / 2},${(y1 + y2) / 2}`);
    lines.push(`${middle} is between ${name} and ${other}`);
  });
  lines.push(`${BARREL} is between ${names[anchor]} and ${ring[0]!.name}`);
  lines.push(shift(BARREL, offset(), fresh()));
  return shuffle(lines, next).join("\n");
}
