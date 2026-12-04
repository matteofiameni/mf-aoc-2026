import { record, solve } from "../engine/run.ts";
import type { AnyDay, Report, Scene, Stage } from "../engine/types.ts";
import { areas } from "./plant/areas.ts";
import { escape, lamps, mark } from "./shell.ts";

const RUN_SECONDS = 20;
/** The first steps play at one per second, so the viewer can follow them. */
const INTRO_STEPS = 3;
const INTRO_RATE = 1;
/** Steps over which the speed doubles after the intro, up to the cruise speed. */
const RAMP_STEPS = 2;

/** Steps per second at a cursor position. It depends only on the cursor, so seeking and replaying keep the same pace. */
function speed(cursor: number, cruise: number): number {
  return Math.min(cruise, INTRO_RATE * 2 ** (Math.max(0, cursor - INTRO_STEPS) / RAMP_STEPS));
}

/** Renders a day and returns the function that tears it down. */
export function dayPage(app: HTMLElement, day: AnyDay): () => void {
  const code = String(day.number).padStart(2, "0");
  app.className = "screen day";
  app.innerHTML = `
    <header class="bar">
      <a class="home" href="#" aria-label="Back to the plant">${mark}<span>Plant</span></a>
      <h1><b>${code}</b> ${areas[day.number - 1]?.name ?? `Day ${day.number}`}</h1>
      ${lamps(day.stars)}
    </header>
    <div class="tabs" role="group" aria-label="Part">
      ${day.parts.map((_, i) => `<button type="button" data-part="${i}" aria-pressed="${i === 0}">Part ${i + 1}</button>`).join("")}
    </div>
    <div class="stage"></div>
    <aside class="status">
      <section class="goal"><h2>Goal</h2><p data-goal></p></section>
      <section><h2>What it is doing</h2><p class="phase" data-phase></p><p data-detail></p></section>
      <section class="ranking"><h2 data-heading></h2><ol data-rows></ol></section>
      <dl class="tiles">
        <div><dt>Step</dt><dd data-step></dd></div>
        <div><dt data-progress></dt><dd data-progress-value></dd></div>
        <div><dt>Solver time</dt><dd data-time></dd></div>
        <div><dt>Stars</dt><dd>${day.stars} / 2</dd></div>
      </dl>
    </aside>
    <footer class="bar controls">
      <button type="button" class="primary" data-play>Play</button>
      <input data-seek type="range" min="0" value="0" aria-label="Step" />
      <button type="button" data-open="input">Input</button>
      <button type="button" data-open="how">How<span> it works</span></button>
      <output data-answer aria-live="off"></output>
    </footer>
    <dialog data-dialog="input" aria-label="Puzzle input">
      <form>
        <h2>Puzzle input</h2>
        <p>The sample is generated. Paste your own input to solve it; it stays in this browser tab.</p>
        <textarea spellcheck="false" aria-label="Puzzle input"></textarea>
        <p class="error" role="alert"></p>
        <div class="actions"><button type="button" data-close>Close</button><button class="primary">Run input</button></div>
      </form>
    </dialog>
    <dialog data-dialog="how" aria-label="How it works">
      <h2>How it works</h2>
      <p><b data-goal></b></p>
      ${day.explanation.map((text) => `<p>${text}</p>`).join("")}
      <p data-note></p>
      <div class="actions">
        <a href="https://adventofcode.com/2026/day/${day.number}" target="_blank" rel="noopener">Read the puzzle</a>
        <button type="button" data-close>Close</button>
      </div>
    </dialog>`;

  const find = <T extends Element>(selector: string) => app.querySelector<T>(selector)!;
  const all = <T extends Element>(selector: string) => [...app.querySelectorAll<T>(selector)];
  const holder = find<HTMLElement>(".stage");
  const play = find<HTMLButtonElement>("[data-play]");
  const seek = find<HTMLInputElement>("[data-seek]");
  const answer = find<HTMLOutputElement>("[data-answer]");
  const raw = find<HTMLTextAreaElement>("textarea");
  const error = find<HTMLElement>(".error");
  const inputDialog = find<HTMLDialogElement>("[data-dialog=input]");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let run: { steps: unknown[]; answer: string | number } = { steps: [], answer: "" };
  let report: (step: number) => Report = day.reporter([], 0);
  let scene: Scene<unknown> | null = null;
  let stage: Stage | null = null;
  let part = 0;
  let cursor = 0;
  let shown = -1;
  let playing = false;
  let last = 0;
  let frame = 0;
  let disposed = false;

  const end = () => run.steps.length + (stage?.tail ?? 0);

  function describe(step: number) {
    const { phase, detail, heading, rows, progress } = report(step);
    find("[data-step]").textContent = `${step} / ${run.steps.length}`;
    find("[data-progress]").textContent = progress.label;
    find("[data-progress-value]").textContent = progress.value;
    find("[data-phase]").textContent = phase;
    find("[data-detail]").textContent = detail;
    find("[data-heading]").textContent = heading;
    find("[data-rows]").innerHTML = rows
      .map(
        ({ label, value, share, color, selected }) => `<li class="${selected ? "selected" : ""}">
          <i${color === undefined ? " hidden" : ` style="background:${escape(color)}"`}></i><b>${escape(label)}</b>
          <span class="meter"${share === undefined ? " hidden" : ` style="--share:${share}"`}></span><span class="value">${escape(String(value))}</span></li>`,
      )
      .join("");
    answer.textContent = step === run.steps.length ? `Answer ${run.answer}` : `Step ${step} of ${run.steps.length}`;
  }

  function paint() {
    stage?.frame(cursor);
    seek.value = String(Math.floor(cursor));
    // Scenes play step k while the cursor runs from k to k + 1: the report describes that step from its start.
    const step = Math.min(Math.ceil(cursor), run.steps.length);
    if (step !== shown) describe(step);
    shown = step;
  }

  function invalidate() {
    if (playing) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(paint);
  }

  function resize() {
    if (!stage || holder.clientWidth === 0) return;
    stage.resize(holder.clientWidth, holder.clientHeight);
    paint();
  }

  function setPlaying(value: boolean) {
    playing = value;
    play.textContent = value ? "Pause" : "Play";
    cancelAnimationFrame(frame);
    if (value) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function tick(now: number) {
    cursor = Math.min(end(), cursor + Math.max(0, (now - last) / 1000) * speed(cursor, end() / RUN_SECONDS));
    last = now;
    paint();
    if (cursor >= end()) setPlaying(false);
    else frame = requestAnimationFrame(tick);
  }

  /** Runs a part on the current input. A failure leaves the previous run on screen. */
  function load(next: number): boolean {
    try {
      const input = day.parse(raw.value);
      const solver = day.parts[next]!;
      const result = record(solver, input);
      const start = performance.now();
      solve(solver, input);
      // Browsers round their clock, so short runs cannot be told apart from zero.
      const elapsed = performance.now() - start;
      const time = elapsed < 0.1 ? "< 0.1 ms" : `${elapsed.toFixed(1)} ms`;
      find("[data-time]").textContent = time;
      find("[data-note]").textContent = `Solver time ${time}, ${day.stars} of 2 stars.`;
      run = result;
    } catch (cause) {
      error.textContent = `${cause instanceof Error ? cause.message : cause}. Check the input and run it again.`;
      if (!inputDialog.open) inputDialog.showModal();
      return false;
    }
    error.textContent = "";
    setPlaying(false);
    stage?.dispose();
    stage = null;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Animation of the algorithm. Drag to turn the camera.");
    try {
      if (!scene) throw new Error("The scene did not load");
      stage = scene(canvas, run.steps, invalidate);
      holder.replaceChildren(canvas);
    } catch {
      // The report and the answer do not need the scene.
      holder.innerHTML = `<p class="notice">The scene is not available; it needs WebGL. The report still follows the run.</p>`;
    }
    part = next;
    for (const button of all("[data-part]")) button.setAttribute("aria-pressed", String(Number((button as HTMLElement).dataset.part) === part));
    report = day.reporter(run.steps, part);
    for (const goal of all("[data-goal]")) goal.textContent = day.goals[part] ?? "";
    cursor = calm ? end() : 0;
    shown = -1;
    seek.max = String(end());
    resize();
    paint();
    setPlaying(!calm);
    return true;
  }

  play.addEventListener("click", () => {
    if (!playing && cursor >= end()) cursor = 0;
    setPlaying(!playing);
  });
  seek.addEventListener("input", () => {
    setPlaying(false);
    cursor = Number(seek.value);
    paint();
  });
  for (const button of all<HTMLButtonElement>("[data-part]")) {
    button.addEventListener("click", () => load(Number(button.dataset.part)));
  }
  for (const button of all<HTMLButtonElement>("[data-open]")) {
    button.addEventListener("click", () => {
      find<HTMLDialogElement>(`[data-dialog=${button.dataset.open}]`).showModal();
    });
  }
  for (const button of all<HTMLButtonElement>("[data-close]")) {
    button.addEventListener("click", () => button.closest("dialog")!.close());
  }
  find("form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (load(part)) inputDialog.close();
  });

  const observer = new ResizeObserver(resize);
  raw.value = day.sample();
  // Scenes draw text on canvas, so the font has to be ready first.
  Promise.allSettled([day.scene(), document.fonts.load('600 84px "Plex Mono"')]).then(([loaded]) => {
    if (disposed) return;
    if (loaded.status === "fulfilled") scene = loaded.value;
    load(0);
    observer.observe(holder);
  });

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    stage?.dispose();
  };
}
