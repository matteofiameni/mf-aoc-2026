export type Roof = "containers" | "stacks" | "sawtooth" | "gantry" | "vault" | "silos" | "boiler" | "loft" | "dome" | "ribbon" | "fans" | "gable";

/** One area per day. Each has two drawers, one per part, so the plant counts 24 doors. */
export const areas: { name: string; roof: Roof }[] = [
  { name: "Goods in", roof: "containers" },
  { name: "Foundry", roof: "stacks" },
  { name: "Press shop", roof: "sawtooth" },
  { name: "Robot cells", roof: "gantry" },
  { name: "Paint line", roof: "vault" },
  { name: "Silo farm", roof: "silos" },
  { name: "Boiler house", roof: "boiler" },
  { name: "Assembly", roof: "loft" },
  { name: "Test bench", roof: "dome" },
  { name: "Wrapping", roof: "ribbon" },
  { name: "Cold store", roof: "fans" },
  { name: "Shipping", roof: "gable" },
];

export const BOARD = { width: 51, depth: 40, thickness: 1.2 };
export const ROADS = { x: [14, 26, 38], z: [14, 26] };

/** Centre of an area, measured from the back corner of the board. */
export function positionOf(index: number): { x: number; z: number } {
  return { x: 8 + (index % 4) * 12, z: 8 + Math.floor(index / 4) * 12 };
}
