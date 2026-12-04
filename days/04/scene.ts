import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { palette } from "./color.ts";
import { COLORS, UNKNOWN, type Step } from "./solver.ts";

const HALL = new THREE.Color("#1e2427");
const BLANK = new THREE.Color("#3b4448");
const CLASH = new THREE.Color("#ff4a2e");
/** Width a stripe aims for on the drum, and the limits of its radius. */
const STRIPE = 0.5;
const R_MIN = 1.6;
const R_MAX = 8;
/** Height of the tallest drum. */
const H_MAX = 9;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

/** A sprite whose text can change; the canvas is redrawn only when it does. */
function counter() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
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
      ctx.font = '600 112px "Plex Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd9a8";
      ctx.fillText(text, 256, 124);
      texture.needsUpdate = true;
    },
  };
}

/** Drum of a period: its circumference holds one round of the program, one column per instruction. */
function drumOf(period: number, stripes: number) {
  const radius = Math.min(R_MAX, Math.max(R_MIN, (period * STRIPE) / (2 * Math.PI)));
  const rows = Math.max(1, Math.ceil(stripes / period));
  const height = Math.min(0.5, H_MAX / rows);
  const width = period < 3 ? 1 : Math.min(1, 2 * radius * Math.sin(Math.PI / period) * 0.9);
  return { radius, rows, height, width };
}

/** A robot cell: the barcode is wound on a print drum whose circumference is the period being tried. */
export const scene: Scene<Step> = (canvas, steps, invalidate) => {
  // The drum shows the stripes read before the verdict: up to the clash, or all of them.
  const reachOf = (step: Step) => (step.clash ? step.clash[1] + 1 : step.barcode.length);
  const drums = steps.map((step) => drumOf(step.period, reachOf(step)));
  const widest = Math.max(R_MIN, ...drums.map((drum) => drum.radius));
  const tallest = Math.max(1, ...drums.map((drum) => drum.rows * drum.height));
  const longest = Math.max(1, ...steps.map((step) => step.barcode.length));
  const tail = Math.ceil(steps.length * 0.25) + 30;
  const span = Math.max(widest * 2, tallest) + 4;

  const world = new THREE.Scene();
  world.background = HALL;
  const fog = new THREE.Fog(HALL, span * 1.6, span * 3.6);
  world.fog = fog;
  const ambient = new THREE.HemisphereLight("#e2e8ea", "#2a3034", 1.8);
  const sun = new THREE.DirectionalLight("#fff3e0", 2);
  sun.position.set(span * 0.5, span, span * 0.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.1, far: span * 4 });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(span * 10, span * 10),
    new THREE.MeshStandardMaterial({ color: brand.slate, roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(widest + 1, widest + 1.3, 0.4, 64),
    new THREE.MeshStandardMaterial({ color: brand.slate80, roughness: 0.6, metalness: 0.3 }),
  );
  base.position.y = 0.2;
  base.receiveShadow = true;
  world.add(ambient, sun, floor, base);

  const drum = new THREE.Group();
  drum.position.y = 0.4;
  const coreShape = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true);
  coreShape.translate(0, 0.5, 0);
  const core = new THREE.Mesh(
    coreShape,
    new THREE.MeshStandardMaterial({ color: brand.slate80, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }),
  );
  core.receiveShadow = true;
  const tileShape = new THREE.BoxGeometry(1, 1, 1);
  const tiles = new THREE.InstancedMesh(
    tileShape,
    new THREE.MeshStandardMaterial({ roughness: 0.45, emissive: "#ffffff", emissiveIntensity: 0.05 }),
    longest,
  );
  tiles.castShadow = true;
  tiles.frustumCulled = false;
  drum.add(core, tiles);
  world.add(drum);

  // The reader rides up and down the drum, one ring around the row it is reading.
  const ringMaterial = new THREE.MeshStandardMaterial({ color: "#000000", emissive: brand.amber, emissiveIntensity: 2 });
  let ringRadius = 0;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 128), ringMaterial);
  ring.rotation.x = Math.PI / 2;
  world.add(ring);

  const total = counter();
  world.add(total.sprite);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, span * 8);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = 1.4;
  controls.target.set(0, tallest / 2, 0);
  let turned = false;
  controls.addEventListener("start", () => {
    turned = true;
  });
  controls.addEventListener("change", invalidate);

  const pipeline = createPipeline(canvas, world, camera);

  const paints = palette.map(({ paint }) => new THREE.Color(paint));
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const place = new THREE.Vector3();
  const stretch = new THREE.Vector3();
  const tint = new THREE.Color();
  let zoom = 1;

  return {
    tail,

    frame(cursor) {
      // Step k plays while the cursor runs from k to k + 1, as the report expects; a whole cursor shows the step just finished.
      const index = Math.max(0, Math.min(steps.length - 1, Math.ceil(cursor) - 1));
      const step = steps[index];
      const finale = smooth(clamp((cursor - steps.length) / tail));
      if (!step) {
        tiles.count = 0;
        pipeline.render();
        return;
      }
      // A step sweeps its stripes for three quarters of its time, then shows the verdict.
      const t = clamp(cursor - index);
      const sweep = smooth(clamp(t / 0.75));
      const verdict = t >= 0.75;
      const { radius, rows, height, width } = drums[index]!;
      const { barcode, period, clash, program } = step;
      const reach = reachOf(step);
      const shown = Math.max(0, Math.min(reach, Math.ceil(reach * sweep)));
      const printing = verdict && program !== null ? smooth(clamp((t - 0.75) / 0.25)) : 0;
      const flash = verdict && clash ? smooth(clamp((t - 0.75) / 0.25)) : 0;
      const top = rows * height;

      core.scale.set(radius - 0.12, top, radius - 0.12);
      for (let i = 0; i < shown; i++) {
        const column = i % period;
        const angle = (column / period) * Math.PI * 2;
        const hit = clash !== null && (i === clash[0] || i === clash[1]);
        const out = radius + (hit && verdict ? 0.25 : 0);
        turn.setFromAxisAngle(up, angle);
        place.set(Math.sin(angle) * out, top - (Math.floor(i / period) + 0.5) * height, Math.cos(angle) * out);
        stretch.set(width, height * 0.88, hit && verdict ? 0.3 : 0.16);
        tiles.setMatrixAt(i, matrix.compose(place, turn, stretch));

        const char = barcode[i]!;
        if (char !== UNKNOWN) {
          tint.copy(paints[COLORS.indexOf(char)]!).multiplyScalar(1 + 0.5 * finale);
        } else if (program !== null && program[column] !== UNKNOWN) {
          // The printer fills an unreadable stripe with the color of its column.
          tint.copy(BLANK).lerp(paints[COLORS.indexOf(program[column]!)]!, 0.75 * printing);
        } else {
          tint.copy(BLANK);
        }
        if (hit && verdict) tint.lerp(CLASH, 0.5).multiplyScalar(1 + 1.5 * flash);
        tiles.setColorAt(i, tint);
      }
      tiles.count = shown;
      tiles.instanceMatrix.needsUpdate = true;
      if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;

      const row = Math.floor(Math.max(0, shown - 1) / period);
      if (ringRadius !== radius) {
        ringRadius = radius;
        ring.geometry.dispose();
        ring.geometry = new THREE.TorusGeometry(radius + 0.3, 0.06, 8, 128);
      }
      ring.position.y = drum.position.y + top - (row + 0.5) * height;
      ringMaterial.emissive.set(clash && verdict ? CLASH : brand.amber);
      ringMaterial.emissiveIntensity = 2 * (1 - finale);
      ring.visible = finale < 0.98;
      controls.target.y = drum.position.y + top / 2;
      if (!turned) {
        const orbit = 0.4 + (cursor / (steps.length + tail)) * 1.2;
        const distance = span * 1.25 * zoom;
        camera.position.set(Math.sin(orbit) * distance, tallest * 0.5 + span * 0.45 * zoom, Math.cos(orbit) * distance);
        camera.lookAt(controls.target);
      }
      // The drum turns slowly; at the verdict it brings the clashing column in front of the viewer.
      const idle = cursor * 0.004;
      let turnTo = 0;
      if (clash) {
        const front = Math.atan2(camera.position.x, camera.position.z) - ((clash[0] % period) / period) * Math.PI * 2;
        turnTo = Math.atan2(Math.sin(front - idle), Math.cos(front - idle));
      }
      drum.rotation.y = idle + turnTo * smooth(clamp((t - 0.5) / 0.4));

      total.set(String(period));
      const size = 1 + finale * 0.5;
      total.sprite.scale.set(6.4 * size, 2 * size, 1);
      total.sprite.position.set(0, drum.position.y + top + 1.4 + finale * 0.6, 0);

      ambient.intensity = 1.8 - 0.9 * finale;
      sun.intensity = 2 - 1.2 * finale;
      pipeline.bloom.strength = 0.25 + 0.3 * finale;

      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the whole drum in view.
      zoom = Math.max(1, 1.4 / camera.aspect);
      fog.near = span * 1.6 * zoom;
      fog.far = span * 3.6 * zoom;
      camera.updateProjectionMatrix();
    },

    dispose() {
      controls.dispose();
      pipeline.dispose();
    },
  };
};
