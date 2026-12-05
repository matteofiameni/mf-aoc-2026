/** Paint of a swatch by the fewest presses that reach its number; the last one holds every longer path. */
export const ramp = ["#f2d675", "#e8c13a", "#e8a03a", "#e07b28", "#d45a2b", "#c8402e", "#a83a5c", "#8a4fb8", "#5e3fa0"];

export const shadeOf = (presses: number) => Math.min(ramp.length, presses) - 1;
