/** Paint of each region, in input order, repeated past the fifth. */
export const paints = ["#c9822e", "#3f9c9a", "#8f72c9", "#86a84a", "#d0583c"];

export const paintOf = (region: number) => paints[region % paints.length]!;

/** Ice of the crystals, and the green a robot glows in once on a shelter. */
export const ice = "#a9d6e5";
export const safe = "#7fd18a";
