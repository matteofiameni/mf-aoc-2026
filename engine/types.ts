export type Answer = number | string;

/** Yields the steps worth watching and returns the answer. */
export type Solver<Input, Step> = (input: Input) => Generator<Step, Answer, void>;

/** A mounted scene. Run data depends only on the cursor, so playback can be scrubbed; the viewer may move the camera. */
export interface Stage {
  /** Steps of extra playback after the last one, reserved for the finale. */
  tail: number;
  frame(cursor: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

/** `invalidate` requests a new frame when the viewer moves the camera. */
export type Scene<Step> = (canvas: HTMLCanvasElement, steps: Step[], invalidate: () => void) => Stage;

/** A line of the live table. `share`, from 0 to 1, draws a meter; `color` a swatch. */
export interface Row {
  label: string;
  value: string | number;
  share?: number;
  color?: string;
  selected?: boolean;
}

/** What the operator reads while the scene plays. */
export interface Report {
  phase: string;
  detail: string;
  heading: string;
  /** The quantity this day counts, with its progress. */
  progress: { label: string; value: string };
  rows: Row[];
}

/** Binds to one run and describes it after any number of steps. */
export type Reporter<Step> = (steps: Step[], part: number) => (step: number) => Report;

export interface Day<Input, Step> {
  number: number;
  /** Stars earned. A last day may grant its second star without a second puzzle. */
  stars: 1 | 2;
  /** One sentence per part. */
  goals: string[];
  explanation: string[];
  parse(raw: string): Input;
  parts: [Solver<Input, Step>] | [Solver<Input, Step>, Solver<Input, Step>];
  /** Generated input, so the demo never ships a real one. */
  sample(): string;
  reporter: Reporter<Step>;
  /** Loaded on demand, so the command line never loads the rendering code. */
  scene(): Promise<Scene<Step>>;
}

// Registry entries differ in their type parameters; each day is checked where it is defined.
export type AnyDay = Day<any, any>;
