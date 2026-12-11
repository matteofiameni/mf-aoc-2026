import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { crate, frost, ice, pivot, trail } from "./color.ts";
import { BINS, ITEM, scale, type Instruction, type Step } from "./solver.ts";

const HALL = new THREE.Color("#141c22");
const SLAB = "#1f2b31";
const STEEL = "#26333a";
/** Half the width of the aisle and the distance between two lines of the program, in scene units. */
const HALF = 9;
const ROW = 0.55;
/** Height the crate rests at, and how high it hops over a mirror. */
const REST = 0.26;
const HOP = 1.1;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);
const count = (n: number | bigint) => n.toLocaleString("en-US");
/** A count of locations above the front: in full up to a million, past it in powers of ten. */
const short = (n: bigint) => {
  const digits = n.toString();
  return digits.length <= 7 ? count(n) : `${digits[0]}.${digits.slice(1, 3)} × ${power(digits.length - 1)}`;
};
const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const power = (d: number) => `10${[...String(d)].map((digit) => SUPERSCRIPT[Number(digit)]).join("")}`;

/** A sprite with one line of text, redrawn only when the text changes. */
function label(width: number, size: number, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round(size * 1.4);
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, toneMapped: false }));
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

/**
 * The cold store: one aisle, its width the accumulator on a signed logarithmic scale, so that
 * item 2026 and a hundred trillion share it, with a mark at every power of ten. Each line of
 * the program is a rack across the aisle. A condition is a gate of ice at its threshold, with
 * frost on the side it lets through; a mirror has its pivot, half its constant, marked on the
 * rack. The crate of the accumulator passes one rack per step: it slides for an addition, hops
 * across for a mirror, and goes straight on where the condition skips the line. Its trail stays
 * on the floor.
 *
 * Part 2 walks back up the aisle from the item at its far end. Before each rack the floor
 * frosts over where the locations that still reach the item lie, brighter where they fill
 * the slice of the scale: one narrow strip at first, wider at every fold, then breaking into
 * bands. The camera follows the front, and both parts pull back for the finale.
 */
export const scene: Scene<Step> = (canvas, all, invalidate) => {
  const steps = all.flatMap((step) => (step.kind === "run" ? [step] : []));
  const backs = all.flatMap((step) => (step.kind === "back" ? [step] : []));
  const ahead = backs.length === 0;
  /** The program, as either part has it. */
  const program: Instruction[] = ahead ? steps.map((step) => step.instruction) : [];
  for (const step of backs) if (step.instruction) program[step.line] = step.instruction;
  const n = program.length;
  const shown = ahead ? steps.length : backs.length;
  const tail = Math.ceil(shown * 0.2) + 30;
  const length = Math.max(1, n) * ROW;

  // The scale reaches past every value the run touches and every constant it reads; part 2 brings its own.
  let most = scale(ITEM);
  for (const { before, after } of steps) most = Math.max(most, Math.abs(scale(before)), Math.abs(scale(after)));
  for (const { x, test } of program) most = Math.max(most, Math.abs(scale(x)), test ? Math.abs(scale(test.y)) : 0);
  const extent = backs[0]?.extent ?? Math.ceil(most + 0.5);
  // Seen down the aisle, negative values go to +x to read left to right; seen up it, to -x.
  const flip = ahead ? -1 : 1;
  const xOf = (value: bigint | number) => flip * (scale(value) / extent) * HALF;
  const zOf = (row: number) => row * ROW;

  const world = new THREE.Scene();
  world.background = HALL;
  const fog = new THREE.Fog(HALL, 18, 60);
  world.fog = fog;
  const ambient = new THREE.HemisphereLight("#e2f1f7", "#1c262b", 1.9);
  const sun = new THREE.DirectionalLight("#f1f7ff", 1.4);
  sun.position.set(HALF * 0.4, 30, -10);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(length * 8 + 200, length * 8 + 200), new THREE.MeshStandardMaterial({ color: brand.slate, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = length / 2;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 1.2, 0.04, length + 2 * ROW), new THREE.MeshStandardMaterial({ color: SLAB, roughness: 0.5, metalness: 0.1 }));
  slab.position.set(0, 0.02, length / 2);
  world.add(ambient, sun, ground, slab);
  const top = 0.04;

  // A mark along the aisle at every power of ten, brighter every third, labelled at its head.
  const marks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 2 * extent + 1);
  const matrix = new THREE.Matrix4();
  const still = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const colour = new THREE.Color();
  let m = 0;
  for (let d = -extent; d <= extent; d++) {
    const x = (flip * Math.sign(d) * Math.log10(1 + 10 ** Math.abs(d)) * HALF) / extent;
    const major = d % 3 === 0;
    marks.setMatrixAt(m, matrix.compose(at.set(x, top + 0.002, length / 2), still, size.set(major ? 0.05 : 0.025, 0.004, length + 2 * ROW)));
    marks.setColorAt(m++, colour.set(d === 0 ? crate : ice).multiplyScalar(d === 0 ? 0.5 : major ? 0.45 : 0.2));
    if (major) {
      const tag = label(256, 44, "#9fc3cf");
      tag.set(d === 0 ? "0" : `${d < 0 ? "−" : ""}${power(Math.abs(d))}`);
      tag.sprite.scale.set(1.4, 0.34, 1);
      tag.sprite.position.set(x, 0.3, ahead ? -1.1 : length + 1.1);
      world.add(tag.sprite);
    }
  }
  world.add(marks);

  // Racks, one per line; gates, frost and pivots where the line has them.
  const racks = new THREE.InstancedMesh(new THREE.BoxGeometry(HALF * 2, 0.03, 0.04), new THREE.MeshBasicMaterial({ color: "#ffffff" }), Math.max(1, n));
  const gated = program.filter((instruction) => instruction.test).length;
  const mirrors = program.filter((instruction) => instruction.kind === "reflect").length;
  const gates = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.12, 0.62, ROW * 0.7),
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.15, emissive: "#1d4a5a", emissiveIntensity: 0.6, transparent: true, opacity: 0.9 }),
    Math.max(1, gated),
  );
  const frosts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.008, ROW * 0.8), new THREE.MeshBasicMaterial({ color: "#ffffff" }), Math.max(1, gated));
  const pivots = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshStandardMaterial({ color: pivot, roughness: 0.3, emissive: "#3a4448" }), Math.max(1, mirrors));
  const gateOf = new Map<number, number>();
  let g = 0;
  let p = 0;
  program.forEach(({ kind, x, test }, k) => {
    const z = zOf(k + 0.5);
    racks.setMatrixAt(k, matrix.makeTranslation(0, top + 0.03, z));
    racks.setColorAt(k, colour.set(STEEL));
    if (test) {
      const gx = Math.max(-HALF, Math.min(HALF, xOf(test.y)));
      gates.setMatrixAt(g, matrix.makeTranslation(gx, top + 0.31, z));
      gates.setColorAt(g, colour.set(ice));
      // Frost from the gate to the end of the aisle the condition lets through.
      const edge = (test.op === "<" ? -1 : 1) * flip * HALF;
      frosts.setMatrixAt(g, matrix.compose(at.set((gx + edge) / 2, top + 0.006, z), still, size.set(Math.max(0.001, Math.abs(edge - gx)), 1, 1)));
      frosts.setColorAt(g, colour.set(frost).multiplyScalar(0.3));
      gateOf.set(k, g++);
    }
    if (kind === "reflect") pivots.setMatrixAt(p++, matrix.makeTranslation(xOf(x / 2n), top + 0.2, z));
  });
  for (const mesh of [racks, gates, frosts, pivots]) mesh.frustumCulled = false;
  world.add(racks, gates, frosts, pivots);

  // Part 2: a tile of frost per slice of the scale the locations reach, in the order of the steps.
  const slice = (2 * HALF) / BINS;
  let tileCount = 0;
  for (const step of backs) for (const share of step.cover) if (share > 0) tileCount++;
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(slice * 0.96, 0.02, ROW * 0.92), new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), Math.max(1, tileCount));
  tiles.frustumCulled = false;
  /** Tiles drawn once each step is done. */
  const tilesAfter = [0];
  let tile = 0;
  for (const { line, cover } of backs) {
    cover.forEach((share, k) => {
      if (share === 0) return;
      const s = -extent + ((k + 0.5) * 2 * extent) / BINS;
      tiles.setMatrixAt(tile, matrix.makeTranslation((flip * s * HALF) / extent, top + 0.012, zOf(line)));
      tiles.setColorAt(tile++, colour.set(ice).lerp(colour.clone().set(trail), 0.15).multiplyScalar(0.12 + 0.55 * share));
    });
    tilesAfter.push(tile);
  }
  tiles.count = 0;
  world.add(tiles);
  const front = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.6, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: trail, toneMapped: false }));
  front.visible = !ahead;
  world.add(front);

  // The trail: the crate's place after each line, and the moving end while a line plays.
  const points = [new THREE.Vector3(xOf(ITEM), top + 0.03, 0), ...steps.map((step, k) => new THREE.Vector3(xOf(step.after), top + 0.03, zOf(k + 1)))];
  // A flat strip per line, wide enough to read from the far end of the aisle.
  const segments = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: trail, toneMapped: false }), Math.max(1, n));
  segments.frustumCulled = false;
  segments.visible = ahead;
  world.add(segments);
  const turn = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const strip = (k: number, a: THREE.Vector3 | null, b: THREE.Vector3 | null) => {
    if (!a || !b) {
      segments.setMatrixAt(k, matrix.makeScale(0, 0, 0));
      return;
    }
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    turn.setFromAxisAngle(UP, Math.atan2(dx, dz));
    at.set((a.x + b.x) / 2, top + 0.03, (a.z + b.z) / 2);
    segments.setMatrixAt(k, matrix.compose(at, turn, size.set(0.09, 0.02, Math.hypot(dx, dz) + 0.09)));
  };
  const end = new THREE.Vector3();

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.42, 0.42),
    new THREE.MeshStandardMaterial({ color: crate, roughness: 0.45, metalness: 0.1, emissive: crate, emissiveIntensity: 0.35 }),
  );
  world.add(box);
  const reading = label(900, 72, "#ffd9a8");
  reading.sprite.scale.set(2.8, 0.31, 1);
  world.add(reading.sprite);

  const location = steps.at(-1)?.after ?? ITEM;
  const reached = backs.at(-1)?.count ?? 1n;
  const banner = label(1600, 120, "#ffd9a8");
  banner.sprite.scale.set(12, 1.26, 1);
  banner.set(ahead ? `Location ${count(location)}` : `${count(reached)} locations`);
  world.add(banner.sprite);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, length * 6 + 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = 1.3;
  let turned = false;
  controls.addEventListener("start", () => {
    turned = true;
  });
  controls.addEventListener("change", invalidate);

  const pipeline = createPipeline(canvas, world, camera);
  let zoom = 1;
  let lit = -1;
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();

  /** Lights the rack, gate and frost of a line, or puts them back. */
  const light = (k: number, on: boolean, taken: boolean) => {
    if (k < 0 || k >= n) return;
    racks.setColorAt(k, colour.set(on ? crate : STEEL).multiplyScalar(on ? 0.8 : 1));
    const gi = gateOf.get(k);
    if (gi !== undefined) {
      gates.setColorAt(gi, colour.set(on ? (taken ? crate : "#e8f6fb") : ice).multiplyScalar(on ? 1.6 : 1));
      frosts.setColorAt(gi, colour.set(frost).multiplyScalar(on ? 1.2 : 0.3));
    }
  };

  return {
    tail,

    frame(cursor) {
      // Step k plays while the cursor runs from k to k + 1; a whole cursor shows the step just finished.
      const index = Math.max(0, Math.min(shown - 1, Math.ceil(cursor) - 1));
      const started = cursor > 0 && shown > 0;
      const t = started ? clamp(cursor - index) : 0;
      const ease = smooth(t);
      const finale = smooth(clamp((cursor - shown) / tail));
      let current = -1;
      let taken = true;
      let followZ: number;

      if (ahead) {
        // The crate: down the aisle one rack per step, across it as the line moves the accumulator.
        const step = started ? steps[index] : undefined;
        if (step) {
          from.set(xOf(step.before), 0, zOf(index));
          to.set(xOf(step.after), 0, zOf(index + 1));
          at.lerpVectors(from, to, ease);
          const lift = step.taken ? (step.instruction.kind === "reflect" ? HOP : 0.25) * Math.sin(Math.PI * t) : 0;
          at.y = top + REST + lift;
          current = index;
          taken = step.taken;
        } else at.set(xOf(ITEM), top + REST, 0);
        box.position.copy(at);
        box.rotation.z = step?.taken && step.instruction.kind === "reflect" ? Math.PI * ease * Math.sign(from.x - to.x || 1) : 0;
        reading.set(count(step ? (t < 0.5 ? step.before : step.after) : ITEM));
        reading.sprite.position.set(at.x, at.y + 0.75, at.z);

        // The trail ends under the crate.
        end.copy(at);
        for (let k = 0; k < n; k++) strip(k, started && k <= index ? points[k]! : null, !started || k > index ? null : k < index ? points[k + 1]! : end);
        segments.instanceMatrix.needsUpdate = true;
        followZ = at.z + 3;
      } else {
        // The front: up the aisle one rack per step, the frost of each step laid as it arrives.
        const back = backs[index]!;
        const was = index > 0 ? backs[index - 1]!.line : n;
        const z = zOf(was) + (zOf(back.line) - zOf(was)) * (started ? ease : 0);
        front.position.set(0, top + 0.04, z);
        tiles.count = started ? tilesAfter[index + 1]! : 0;
        box.position.set(xOf(ITEM), top + REST, zOf(n));
        box.rotation.z = 0;
        reading.set(started ? short(back.count) : "1");
        reading.sprite.position.set(0, top + 0.8, z);
        if (started && back.instruction) current = back.line;
        followZ = z - 3;
      }
      (reading.sprite.material as THREE.SpriteMaterial).opacity = 1 - finale;

      if (finale > 0) current = -1;
      if (current !== lit) {
        light(lit, false, false);
        lit = current;
      }
      if (current >= 0) light(current, t > 0.1, taken);
      racks.instanceColor!.needsUpdate = true;
      if (gates.instanceColor) gates.instanceColor.needsUpdate = true;
      if (frosts.instanceColor) frosts.instanceColor.needsUpdate = true;

      // Camera: behind the crate or the front, looking the way it goes, then high over the whole aisle.
      if (!turned) {
        const orbit = -0.35 + (cursor / (shown + tail)) * 0.7;
        const followX = ahead ? at.x * 0.35 : 0;
        const wholeZ = length / 2;
        const tx = followX * (1 - finale);
        const tz = followZ + (wholeZ - followZ) * finale;
        const distance = (15 + (length * 0.75 + 10 - 15) * finale) * zoom;
        controls.target.set(tx, 0, tz);
        const back = ahead ? -1 : 1;
        camera.position.set(tx + Math.sin(orbit) * distance * 0.5, distance * (0.9 + 0.7 * finale), tz + back * Math.cos(orbit) * distance * (0.8 - 0.4 * finale));
        camera.lookAt(controls.target);
        fog.near = (18 + length * finale) * zoom;
        fog.far = (60 + length * 3 * finale) * zoom;
      }

      banner.sprite.visible = finale > 0.05;
      (banner.sprite.material as THREE.SpriteMaterial).opacity = finale;
      banner.sprite.position.set(0, 3 + finale * 2, ahead ? length + 1 : -1);
      banner.sprite.scale.set(12 + length * 0.12, (12 + length * 0.12) * 0.105, 1);

      ambient.intensity = 1.9 - 0.6 * finale;
      pipeline.bloom.strength = 0.3 + 0.35 * finale;
      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the aisle in view.
      zoom = Math.max(1, 1.5 / camera.aspect);
      camera.updateProjectionMatrix();
    },

    dispose() {
      controls.dispose();
      pipeline.dispose();
    },
  };
};
