import { ROBOT, SHELTER, moveFrom, type Step } from "./solver.ts";

/** A region as the floor holds it: its map, where its robots start, and its shelters. */
export type FloorRegion = { rows: string[]; height: number; width: number; starts: number[]; shelters: Set<number> };

/**
 * The robots as a run leaves them after any number of steps, shared by the report and the
 * scene. Steps are applied in order; `seek` restarts on a rewind.
 */
export function createFloor(steps: Step[]) {
  const first = steps[0];
  const regions: FloorRegion[] = (first?.kind === "regions" ? first.regions : []).map((rows) => {
    const width = rows[0]?.length ?? 0;
    const starts: number[] = [];
    const shelters = new Set<number>();
    rows.forEach((row, r) =>
      [...row].forEach((tile, c) => {
        if (tile === ROBOT) starts.push(r * width + c);
        if (tile === SHELTER) shelters.add(r * width + c);
      }),
    );
    return { rows, height: rows.length, width, starts, shelters };
  });
  const positions = regions.map((region) => Int32Array.from(region.starts));
  /** Instructions sent to each region, and what its search reported in part 2. */
  const sent = new Int32Array(regions.length);
  const expanded = new Int32Array(regions.length).fill(-1);
  const bounds = new Int32Array(regions.length).fill(-1);
  /** Times each cell has been entered, per region, for the trails. */
  const visits = regions.map((region) => new Uint16Array(region.height * region.width));
  /** Region of the latest step, -1 before the first instruction. */
  let current = -1;
  let applied = 0;

  const reset = () => {
    regions.forEach((region, i) => {
      positions[i]!.set(region.starts);
      visits[i]!.fill(0);
    });
    sent.fill(0);
    expanded.fill(-1);
    bounds.fill(-1);
    current = -1;
    applied = 0;
  };

  const step = (region: number, robot: number, dir: number) => {
    const at = positions[region]![robot]!;
    const to = moveFrom(regions[region]!, at, dir);
    positions[region]![robot] = to;
    if (to !== at) visits[region]![to]!++;
  };

  const apply = (s: Step) => {
    if (s.kind === "regions") return;
    current = s.region;
    if (s.kind === "plan") {
      expanded[s.region] = s.expanded;
      bounds[s.region] = s.bound;
    } else if (s.kind === "move") {
      step(s.region, s.robot, s.dir);
      sent[s.region]!++;
    } else {
      for (let robot = 0; robot < positions[s.region]!.length; robot++) step(s.region, robot, s.dir);
      sent[s.region]!++;
    }
  };

  return {
    regions,
    positions,
    sent,
    expanded,
    bounds,
    visits,
    get current() {
      return current;
    },
    /** Robots of a region on a shelter right now. */
    sheltered(region: number) {
      let count = 0;
      for (const cell of positions[region]!) if (regions[region]!.shelters.has(cell)) count++;
      return count;
    },
    /** Applies the steps before `target`. */
    seek(target: number) {
      if (target < applied) reset();
      for (; applied < target; applied++) apply(steps[applied]!);
    },
  };
}

export type Floor = ReturnType<typeof createFloor>;
