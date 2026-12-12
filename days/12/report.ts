import type { Report, Reporter, Row } from "../../engine/types.ts";
import { EXPANSIONS, LEVELS, SIDES, type Port, type Step } from "./solver.ts";

const count = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, word: string, many = `${word}s`) => `${count(n)} ${n === 1 ? word : many}`;
const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** Short enough for a row of the table: in full up to a billion, past it in powers of ten. */
const short = (n: number) => {
  const digits = String(n);
  if (digits.length <= 10) return count(n);
  const power = [...String(digits.length - 1)].map((d) => SUPERSCRIPT[Number(d)]).join("");
  return `${digits[0]}.${digits.slice(1, 4)} × 10${power}`;
};
const side = (port: Port) => SIDES[port.side]![0]!.toUpperCase() + SIDES[port.side]!.slice(1);

export const reporter: Reporter<Step> = (steps) => {
  const blocks = steps.filter((step) => step.kind === "block").length;
  const rooms = Math.round(blocks / LEVELS);

  return (target): Report => {
    const k = Math.max(0, Math.min(steps.length, target));
    const latest = steps[k - 1];
    const built = Math.min(k, blocks);
    const progress = { label: "Blocks", value: `${count(built)} / ${count(blocks)}` };

    if (!latest) {
      return {
        progress,
        phase: `${plural(rooms, "room")}, ${plural(LEVELS, "level")} of blocks`,
        detail: "Each block keeps only the doorways of its outer walls that lead to another, and the fewest steps between them",
        heading: "The block",
        rows: [],
      };
    }

    const most = Math.max(1, ...latest.routes.map((route) => route.steps));
    const rows: Row[] = [
      { label: "Side", value: `${short(latest.size)} cells` },
      ...latest.routes.map(
        (route): Row => ({
          label: `${side(latest.ports[route.from]!)} ↔ ${side(latest.ports[route.to]!).toLowerCase()}`,
          value: short(route.steps),
          share: route.steps / most,
          selected: latest.kind === "cross",
        }),
      ),
    ];

    if (latest.kind === "cross") {
      return {
        progress,
        phase: `${count(latest.routes[0]!.steps)} steps from the leftmost column to the rightmost`,
        detail: `Across room "${latest.room}" after ${plural(EXPANSIONS, "expansion")}, ${short(latest.size)} cells a side`,
        heading: "The way across",
        rows,
      };
    }

    const live = latest.ports.length;
    return {
      progress,
      phase: `Level ${latest.level} of ${LEVELS}: room "${latest.room}"`,
      detail:
        live === 0
          ? "No doorway of its outer walls leads to another: a solid block"
          : `${plural(live, "live doorway")}, joined by ${plural(latest.routes.length, "shortest way")}`,
      heading: `Room "${latest.room}" at level ${latest.level}`,
      rows,
    };
  };
};
