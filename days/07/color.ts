import type { How } from "./solver.ts";

/** Paint of a location by how it got its place. */
export const paints: Record<How, string> = {
  at: "#c9822e",
  offset: "#3f9c9a",
  between: "#8f72c9",
  back: "#86a84a",
  solved: "#d0583c",
};

/** The location the part asks for, once found. */
export const found = "#e8c13a";
