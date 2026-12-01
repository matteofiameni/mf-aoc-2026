import { record } from "../../engine/run.ts";
import type { AnyDay } from "../../engine/types.ts";
import { lamps, mark } from "../shell.ts";
import { areas } from "./areas.ts";
import { createFactory, FINALE } from "./factory.ts";

const FLIGHT = 900;

/** The finale plays once per visit. */
let celebrated = false;

/** Renders the plant overview and returns the function that tears it down. */
export function plantPage(app: HTMLElement, days: AnyDay[]): () => void {
  const solved: number[] = areas.map((_, i) => days.find((d) => d.number === i + 1)?.stars ?? 0);
  const stars = solved.reduce((sum, parts) => sum + parts, 0);
  const code = (i: number) => String(i + 1).padStart(2, "0");

  app.className = "screen plant";
  app.innerHTML = `
    <header class="bar">
      ${mark}
      <h1>North Plant</h1>
      <p class="edition">Advent of Code 2026</p>
      <p class="stars"><b>${stars}</b> of 24 stars</p>
    </header>
    <nav class="areas" aria-label="Areas">
      ${areas
        .map((area, i) => {
          const body = `<b>${code(i)}</b><span class="name">${area.name}</span>`;
          return solved[i]
            ? `<a href="#day-${i + 1}" data-area="${i}" aria-label="Day ${i + 1}, ${area.name}, ${solved[i]} of 2 stars">${body}${lamps(solved[i]!)}</a>`
            : `<div class="off" data-area="${i}">${body}<span class="date">${i + 1} Dec</span></div>`;
        })
        .join("")}
    </nav>
    <div class="stage"><canvas role="img" aria-label="Scale model of the plant on a table, ${stars} of 24 doors open"></canvas>
    </div>
    <footer class="bar log"><span data-log role="status"></span><a class="author" href="https://matteofiameni.com" target="_blank" rel="noopener">matteofiameni.com</a></footer>`;

  const canvas = app.querySelector("canvas")!;
  const holder = app.querySelector<HTMLElement>(".stage")!;
  const entries = [...app.querySelectorAll<HTMLElement>("[data-area]")];
  const log = app.querySelector("[data-log]")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let disposed = false;
  let frame = 0;
  let flight: { index: number; start: number } | null = null;
  let party: number | null = null;
  let factory: ReturnType<typeof createFactory> | null = null;

  const idle =
    stars === 24
      ? "All 24 doors are open. Select an area to enter."
      : matchMedia("(pointer: coarse)").matches
        ? "Tap a lit area to enter. Drag to turn the plant."
        : "Select a lit area to enter. Drag to turn the plant, scroll to zoom.";

  const runs = new Map<number, string>();

  function status(index: number | null) {
    if (index === null) return idle;
    const known = runs.get(index);
    if (known) return known;
    const area = areas[index]!;
    if (!solved[index]) return `${area.name} has no power yet. It opens on ${index + 1} December.`;
    const day = days.find((d) => d.number === index + 1)!;
    const input = day.parse(day.sample());
    const start = performance.now();
    const steps = record(day.parts[0], input).steps.length;
    const time = (performance.now() - start).toFixed(1);
    const line = `${area.name}: ${solved[index]} of 2 stars. Part 1 ran its sample in ${steps} steps and ${time} ms.`;
    runs.set(index, line);
    return line;
  }

  let hovered: number | null = null;
  function hover(index: number | null) {
    if (index === hovered) return;
    hovered = index;
    factory?.hover(index);
    entries.forEach((entry, i) => entry.classList.toggle("hover", i === index));
    canvas.style.cursor = index !== null && solved[index] ? "pointer" : "";
    log.textContent = status(index);
    if (calm) frame = requestAnimationFrame(paint);
  }

  function enter(index: number) {
    if (!solved[index] || flight || party !== null) return;
    if (calm || !factory) location.hash = `#day-${index + 1}`;
    else flight = { index, start: performance.now() };
  }

  function paint(now: number) {
    if (disposed || !factory) return;
    if (flight) {
      const progress = Math.min(1, (now - flight.start) / FLIGHT);
      factory.flyTo(flight.index, Math.max(0, progress));
      holder.classList.add("flying");
      if (progress === 1) {
        location.hash = `#day-${flight.index + 1}`;
        return;
      }
    }
    if (party !== null && !flight) {
      const elapsed = celebrated || calm ? FINALE : (now - party) / 1000;
      factory.finale(Math.max(0, elapsed));
      if (elapsed >= FINALE) {
        celebrated = true;
        party = null;
      }
    }
    factory.frame(calm ? 12 : now / 1000);
    if (!calm) frame = requestAnimationFrame(paint);
  }

  entries.forEach((entry, i) => {
    entry.addEventListener("pointerenter", () => hover(i));
    entry.addEventListener("pointerleave", () => hover(null));
    entry.addEventListener("focus", () => hover(i));
    entry.addEventListener("click", (event) => {
      if (!solved[i] || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      enter(i);
    });
  });

  let press = { x: 0, y: 0 };
  const point = (event: PointerEvent) => factory?.pick(event.offsetX, event.offsetY) ?? null;
  canvas.addEventListener("pointermove", (event) => hover(point(event)));
  canvas.addEventListener("pointerleave", () => hover(null));
  canvas.addEventListener("pointerdown", (event) => {
    press = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener("pointerup", (event) => {
    const index = point(event);
    // A drag turns the camera; only a still press enters an area.
    if (index !== null && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 6) enter(index);
  });

  const observer = new ResizeObserver(() => {
    if (!factory || holder.clientWidth === 0) return;
    factory.resize(holder.clientWidth, holder.clientHeight);
    if (calm) frame = requestAnimationFrame(paint);
  });

  log.textContent = status(null);
  // Door numbers are drawn on canvas, so the font has to be ready first.
  document.fonts.load('600 76px "Plex Mono"').finally(() => {
    if (disposed) return;
    try {
      factory = createFactory(canvas, solved, () => {
        if (calm) frame = requestAnimationFrame(paint);
      });
    } catch {
      log.textContent = "The model needs WebGL. Every lit area still opens from the list.";
      return;
    }
    if (stars === 24) party = performance.now();
    observer.observe(holder);
    frame = requestAnimationFrame(paint);
  });

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    factory?.dispose();
  };
}
