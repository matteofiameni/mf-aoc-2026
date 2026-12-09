import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { createBoard, type Board } from "./board.ts";
import { paints, tin, trial } from "./color.ts";
import { microseconds } from "./report.ts";
import { SIDES, type Step } from "./solver.ts";

const HALL = new THREE.Color("#1d2326");
const LAMINATE = "#1f4a3a";
const PULSE = new THREE.Color("#ffd9a8");
const FAIL = new THREE.Color(brand.red);
const GUESS = new THREE.Color(trial);
/** Longer side of the board, in scene units. */
const PLAN = 18;
const TRACE = 0.06;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

/** A sprite with one line of text, redrawn only when the text changes. */
function label(width: number, size: number, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round(size * 1.4);
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, toneMapped: false }),
  );
  let shown = "";
  return {
    sprite,
    set(text: string) {
      if (text === shown) return;
      shown = text;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = "center";
      ctx.fillStyle = color;
      ctx.font = `600 ${size}px "Plex Mono", monospace`;
      ctx.fillText(text, canvas.width / 2, size * 1.05, canvas.width - 16);
      texture.needsUpdate = true;
    },
  };
}

/** The cells of the loop in order, from the complete board, or none if it is not one loop. */
function loopOf(board: Board): number[] {
  const start = board.sides.findIndex((sides) => sides !== 0);
  if (start < 0) return [];
  const step = [-board.width, 1, board.width, -1];
  const order: number[] = [];
  let previous = -1;
  let cell = start;
  do {
    order.push(cell);
    const sides = board.sides[cell]!;
    let next = -1;
    for (let side = 0; side < SIDES; side++) {
      const other = cell + step[side]!;
      if (sides & (1 << side) && other !== previous) {
        next = other;
        break;
      }
    }
    previous = cell;
    cell = next;
  } while (cell >= 0 && cell !== start && order.length <= board.cells);
  return cell === start ? order : [];
}

/**
 * The test bench: the mainboard lies on the bench, one square pad per tile and a chip on every
 * obstruction. Each connection of a tile is an arm from its centre to its edge, tin if undamaged, painted
 * by the trace it belongs to once the tile is complete. Part 1 raises the traces as they are
 * deduced; part 2 lays the wires, guesses glowing, and takes back in red what a contradiction
 * undoes. At the end a pulse runs once around the loop.
 */
export const scene: Scene<Step> = (canvas, steps, invalidate) => {
  // Two boards: before and after the step that plays, so a step can animate what it changes.
  const before = createBoard(steps);
  const after = createBoard(steps);
  const { height, width, cells } = after;
  const part = steps.some((step) => step.kind === "wire" || step.kind === "retreat") ? 1 : 0;
  const tail = Math.ceil(steps.length * 0.25) + 30;
  const cell = PLAN / Math.max(width, height, 1);
  const span = Math.max(width, height) * cell;
  const centre = (index: number, out: THREE.Vector3) =>
    out.set(((index % width) - (width - 1) / 2) * cell, 0, (Math.floor(index / width) - (height - 1) / 2) * cell);

  const world = new THREE.Scene();
  world.background = HALL;
  const fog = new THREE.Fog(HALL, span * 1.8, span * 4);
  world.fog = fog;
  const ambient = new THREE.HemisphereLight("#e2e8ea", "#2a3034", 1.6);
  const sun = new THREE.DirectionalLight("#fff3e0", 1.9);
  sun.position.set(span * 0.3, span, span * 0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.1, far: span * 4 });
  const bench = new THREE.Mesh(
    new THREE.PlaneGeometry(span * 12, span * 12),
    new THREE.MeshStandardMaterial({ color: brand.slate, roughness: 0.95 }),
  );
  bench.rotation.x = -Math.PI / 2;
  bench.receiveShadow = true;
  const laminate = new THREE.Mesh(
    new THREE.BoxGeometry(width * cell + cell, 0.12, height * cell + cell),
    new THREE.MeshStandardMaterial({ color: LAMINATE, roughness: 0.7 }),
  );
  laminate.position.y = 0.06;
  laminate.receiveShadow = laminate.castShadow = true;
  world.add(ambient, sun, bench, laminate);
  const top = 0.12;

  const matrix = new THREE.Matrix4();
  const still = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const colour = new THREE.Color();

  // Pads under every open tile, chips on the obstructions.
  const pads = new THREE.InstancedMesh(
    new THREE.BoxGeometry(cell * 0.82, 0.01, cell * 0.82),
    new THREE.MeshStandardMaterial({ color: "#2c5c48", roughness: 0.6 }),
    Math.max(1, cells),
  );
  const chips = new THREE.InstancedMesh(
    new THREE.BoxGeometry(cell * 0.86, cell * 0.5, cell * 0.86),
    new THREE.MeshStandardMaterial({ color: "#15191b", roughness: 0.4, metalness: 0.3 }),
    Math.max(1, cells),
  );
  let padCount = 0;
  let chipCount = 0;
  for (let index = 0; index < cells; index++) {
    centre(index, at);
    if (after.blocked[index]) {
      at.y = top + cell * 0.25;
      chips.setMatrixAt(chipCount++, matrix.setPosition(at));
    } else {
      at.y = top + 0.005;
      pads.setMatrixAt(padCount++, matrix.setPosition(at));
    }
  }
  pads.count = padCount;
  chips.count = chipCount;
  chips.castShadow = true;
  pads.receiveShadow = true;
  world.add(pads, chips);

  // Arm k of tile i is instance 4i + k: a strip from the centre to side k. Joints sit on complete tiles.
  const arms = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35, metalness: 0.6 }),
    Math.max(1, cells * SIDES),
  );
  const jointShape = new THREE.CylinderGeometry(cell * 0.2, cell * 0.2, TRACE * 1.2, 12);
  const joints = new THREE.InstancedMesh(
    jointShape,
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35, metalness: 0.6 }),
    Math.max(1, cells),
  );
  arms.frustumCulled = joints.frustumCulled = false;
  arms.castShadow = true;
  world.add(arms, joints);

  const paint = paints.map((hex) => new THREE.Color(hex));
  const given = new THREE.Color(tin);
  const loose = new THREE.Color(trial).multiplyScalar(0.6);
  const offset = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ] as const;

  /** Writes the arm of `index` across `side`, grown to `reach` (0 to 1), in `tint` scaled by `glow`. */
  const writeArm = (index: number, side: number, reach: number, tint: THREE.Color, glow: number) => {
    const [dx, dz] = offset[side]!;
    const length = (cell / 2) * reach;
    centre(index, at);
    at.x += (dx * length) / 2;
    at.z += (dz * length) / 2;
    at.y = top + TRACE / 2 + 0.01;
    const thick = cell * 0.3;
    size.set(dx !== 0 ? Math.max(0.0001, length) : thick, TRACE, dz !== 0 ? Math.max(0.0001, length) : thick);
    arms.setMatrixAt(index * SIDES + side, matrix.compose(at, still, size));
    arms.setColorAt(index * SIDES + side, colour.copy(tint).multiplyScalar(glow));
  };
  const hideArm = (index: number, side: number) => {
    arms.setMatrixAt(index * SIDES + side, matrix.makeScale(0, 0, 0));
  };
  const writeJoint = (index: number, lift: number, tint: THREE.Color, glow: number) => {
    centre(index, at).y = top + TRACE / 2 + 0.012 + lift;
    joints.setMatrixAt(index, matrix.compose(at, still, size.set(1, 1, 1)));
    joints.setColorAt(index, colour.copy(tint).multiplyScalar(glow));
  };
  const hideJoint = (index: number) => joints.setMatrixAt(index, matrix.makeScale(0, 0, 0));

  /** The paint of a tile on `board`: its trace once complete, tin if given, else the paint of a loose end. */
  const tintOf = (board: Board, index: number) => {
    if (board.given[index]) return given;
    const trace = board.traceAt(index);
    return trace >= 0 ? paint[trace]! : loose;
  };
  /** Draws a tile as `board` holds it, at rest. */
  const drawTile = (board: Board, index: number, glow = 1) => {
    const sides = board.sides[index]!;
    const tint = tintOf(board, index);
    for (let side = 0; side < SIDES; side++) {
      if (sides & (1 << side)) writeArm(index, side, 1, tint, glow);
      else hideArm(index, side);
    }
    if (board.traceAt(index) >= 0) writeJoint(index, 0, tint, glow);
    else hideJoint(index);
  };

  // The finished board, for the pulse of the finale.
  const final = createBoard(steps);
  final.seek(steps.length);
  const loop = part === 1 ? loopOf(final) : [];
  const total = final.total;

  const banner = label(1600, 120, "#ffd9a8");
  banner.sprite.scale.set(12, 1.26, 1);
  banner.sprite.position.set(0, 3.2, 0);
  world.add(banner.sprite);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, span * 10);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = 1.3;
  controls.target.set(0, 0, 0);
  let turned = false;
  controls.addEventListener("start", () => {
    turned = true;
  });
  controls.addEventListener("change", invalidate);

  const pipeline = createPipeline(canvas, world, camera);
  let zoom = 1;
  /** The step whose state the instances hold at rest, and the tiles the playing step animates. */
  let drawn = -2;
  let animated: number[] = [];
  let pulsing: number[] = [];

  const flush = () => {
    arms.instanceMatrix.needsUpdate = true;
    if (arms.instanceColor) arms.instanceColor.needsUpdate = true;
    joints.instanceMatrix.needsUpdate = true;
    if (joints.instanceColor) joints.instanceColor.needsUpdate = true;
  };

  return {
    tail,

    frame(cursor) {
      // Step k plays while the cursor runs from k to k + 1; a whole cursor shows the step just finished.
      const index = Math.max(0, Math.min(steps.length - 1, Math.ceil(cursor) - 1));
      const started = cursor > 0;
      const t = started ? clamp(cursor - index) : 0;
      const finale = smooth(clamp((cursor - steps.length) / tail));
      if (!turned) {
        const orbit = 0.35 + (cursor / (steps.length + tail)) * 0.6;
        const distance = span * 1.15 * zoom;
        camera.position.set(Math.sin(orbit) * distance, span * 1.75 * zoom, Math.cos(orbit) * distance);
        camera.lookAt(controls.target);
      }

      // At rest the instances show the board after this step; a new step redraws every tile once.
      const target = started ? index + 1 : 1;
      if (drawn !== target) {
        before.seek(started ? index : 1);
        after.seek(target);
        for (let i = 0; i < cells; i++) drawTile(after, i);
        drawn = target;
        animated = [];
        const step = steps[index];
        if (started && step) {
          if (step.kind === "deduce") animated = [step.cell];
          else if (step.kind === "wire") animated = [step.from, step.to];
          else if (step.kind === "retreat") animated = [...Array(cells).keys()].filter((i) => before.sides[i] !== after.sides[i]);
        }
      }
      for (const i of pulsing) drawTile(after, i);
      pulsing = [];

      // The playing step: a deduced trace rises and glows, a wire grows, a retreat fades in red.
      const step = steps[index];
      const rise = smooth(clamp(t / 0.6));
      if (started && step && finale === 0) {
        for (const i of animated) {
          if (step.kind === "deduce") {
            const tint = tintOf(after, i);
            const sides = after.sides[i]!;
            for (let side = 0; side < SIDES; side++) if (sides & (1 << side)) writeArm(i, side, rise, tint, 1 + 3 * (1 - rise));
            writeJoint(i, (1 - rise) * 0.5, tint, 1 + 3 * (1 - rise));
          } else if (step.kind === "wire") {
            const other = i === step.from ? step.to : step.from;
            const side = other === i - width ? 0 : other === i + 1 ? 1 : other === i + width ? 2 : 3;
            const tint = step.guess ? GUESS : tintOf(after, i);
            const glow = step.guess ? 2.5 : 1 + 2 * (1 - rise);
            writeArm(i, side, rise, tint, glow);
          } else {
            // Arms the retreat removes: drawn from the board before it, shrinking in red.
            const gone = before.sides[i]! & ~after.sides[i]!;
            for (let side = 0; side < SIDES; side++) if (gone & (1 << side)) writeArm(i, side, 1 - rise, FAIL, 2);
          }
        }
        pulsing = animated;
      }

      // Finale: in part 2 a pulse runs once around the loop; then the banner gives the print time.
      if (finale > 0 && loop.length > 0) {
        const head = Math.floor(finale * loop.length);
        const trail = Math.max(8, Math.floor(loop.length / 12));
        for (let k = Math.max(0, head - trail); k <= Math.min(loop.length - 1, head); k++) {
          const i = loop[k]!;
          const glow = 1 + 4 * (1 - (head - k) / trail);
          const sides = after.sides[i]!;
          for (let side = 0; side < SIDES; side++) if (sides & (1 << side)) writeArm(i, side, 1, PULSE, glow);
          writeJoint(i, 0, PULSE, glow);
          pulsing.push(i);
        }
      }
      flush();

      banner.set(`${microseconds(total)} to print`);
      banner.sprite.visible = finale > 0.05;
      (banner.sprite.material as THREE.SpriteMaterial).opacity = finale;
      banner.sprite.position.y = 2.6 + finale * 0.6;

      ambient.intensity = 1.6 - 0.7 * finale;
      sun.intensity = 1.9 - 1 * finale;
      pipeline.bloom.strength = 0.25 + 0.35 * finale;
      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the whole board in view.
      zoom = Math.max(1, 1.4 / camera.aspect);
      fog.near = span * 1.8 * zoom;
      fog.far = span * 4 * zoom;
      camera.updateProjectionMatrix();
    },

    dispose() {
      controls.dispose();
      pipeline.dispose();
    },
  };
};
