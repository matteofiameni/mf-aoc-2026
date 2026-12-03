import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { sizeOf, sizes } from "./size.ts";
import { corners, type Square, type Step } from "./solver.ts";

const OIL = new THREE.Color("#1f2326");
/** Width of the die plate, whatever the size of the map. */
const PLATE = 24;
/** Height the press head rests at above the plate. */
const REST = 2.4;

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

/** A press shop: the map is a die plate with a punch per tree, and every square found is stamped into the sheet. */
export const scene: Scene<Step> = (canvas, steps, invalidate) => {
  const rows = Math.max(1, ...steps.map((step) => step.row + 1));
  // Every corner is a tree, so the trees bound the plate.
  const cols = Math.max(1, ...steps.map((step) => step.col + 1));
  const unit = PLATE / Math.max(rows, cols, 8);
  const xOf = (col: number) => (col - (cols - 1) / 2) * unit;
  const zOf = (row: number) => (row - (rows - 1) / 2) * unit;

  // Squares in the order they are found; squares of step i start at first[i].
  const found: Square[] = [];
  const first: number[] = [];
  for (const step of steps) {
    first.push(found.length);
    found.push(...step.squares);
  }
  first.push(found.length);
  const punchOf = new Map(steps.map((step, index) => [step.row * cols + step.col, index]));
  const cornersOf = found.map((square) => corners(square).map(([r, c]) => punchOf.get(r * cols + c)!));
  const corneredBy = new Array<number>(steps.length).fill(0);
  for (const punches of cornersOf) for (const punch of punches) corneredBy[punch]!++;
  const busiest = Math.max(1, ...corneredBy);
  const tail = Math.ceil(steps.length * 0.25) + 30;
  const span = PLATE + 4;

  const world = new THREE.Scene();
  world.background = OIL;
  const fog = new THREE.Fog(OIL, span * 1.4, span * 3.2);
  world.fog = fog;
  const ambient = new THREE.HemisphereLight("#dfe6ea", "#2c3236", 1.8);
  const sun = new THREE.DirectionalLight("#fff1dc", 2);
  sun.position.set(span * 0.4, span, span * 0.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.1, far: span * 4 });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(span * 10, span * 10),
    new THREE.MeshStandardMaterial({ color: brand.slate, roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.8;
  floor.receiveShadow = true;
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(cols * unit + 1.2, 0.8, rows * unit + 1.2),
    new THREE.MeshStandardMaterial({ color: brand.slate80, roughness: 0.55, metalness: 0.4 }),
  );
  plate.position.y = -0.4;
  plate.receiveShadow = true;
  world.add(ambient, sun, floor, plate);

  // One punch per tree, taller the more squares it is a corner of.
  const punchShape = new THREE.CylinderGeometry(Math.min(0.32 * unit, 0.4), Math.min(0.38 * unit, 0.48), 1, 12);
  punchShape.translate(0, 0.5, 0);
  const punches = new THREE.InstancedMesh(
    punchShape,
    new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.5, emissive: "#ffffff", emissiveIntensity: 0.04 }),
    Math.max(1, steps.length),
  );
  punches.count = steps.length;
  punches.castShadow = true;
  punches.frustumCulled = false;

  // Four thin bars per square, stamped flat on the sheet.
  const barShape = new THREE.BoxGeometry(1, 1, 1);
  barShape.translate(0, 0.5, 0);
  const bars = new THREE.InstancedMesh(
    barShape,
    new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: "#ffffff", emissiveIntensity: 0.12 }),
    Math.max(1, found.length * 4),
  );
  bars.frustumCulled = false;
  world.add(punches, bars);
  const paints = sizes.map(({ paint }) => new THREE.Color(paint));
  const sizeOfFound = found.map(({ dr, dc }) => sizeOf(dr, dc));

  const head = new THREE.Group();
  const ram = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.9, 1.4),
    new THREE.MeshStandardMaterial({ color: brand.mist, roughness: 0.35, metalness: 0.6 }),
  );
  ram.position.y = 0.45;
  ram.castShadow = true;
  const die = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.3, 20),
    new THREE.MeshStandardMaterial({ color: "#000000", emissive: brand.amber, emissiveIntensity: 2 }),
  );
  die.position.y = -0.1;
  const glow = new THREE.PointLight(brand.amber, 0, 6, 1.6);
  glow.position.y = -0.4;
  head.add(ram, die, glow);
  world.add(head);

  const total = counter();
  world.add(total.sprite);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, span * 8);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.1;
  controls.maxPolarAngle = 1.3;
  let turned = false;
  controls.addEventListener("start", () => {
    turned = true;
  });
  controls.addEventListener("change", invalidate);

  const pipeline = createPipeline(canvas, world, camera);

  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const place = new THREE.Vector3();
  const stretch = new THREE.Vector3();
  const tint = new THREE.Color();
  const used = new Array<number>(steps.length);
  const barWidth = Math.min(0.14 * unit, 0.2);
  let zoom = 1;

  /** Draws the four sides of square `index`, raised by `lift` while it is being stamped. */
  function stamp(index: number, lift: number, heat: number) {
    const points = corners(found[index]!);
    tint.copy(paints[sizeOfFound[index]!]!).multiplyScalar(heat);
    for (let side = 0; side < 4; side++) {
      const [r1, c1] = points[side]!;
      const [r2, c2] = points[(side + 1) % 4]!;
      const dx = xOf(c2) - xOf(c1);
      const dz = zOf(r2) - zOf(r1);
      turn.setFromAxisAngle(up, -Math.atan2(dz, dx));
      place.set((xOf(c1) + xOf(c2)) / 2, 0.01 + lift, (zOf(r1) + zOf(r2)) / 2);
      stretch.set(Math.hypot(dx, dz) + barWidth, 0.05, barWidth);
      bars.setMatrixAt(index * 4 + side, matrix.compose(place, turn, stretch));
      bars.setColorAt(index * 4 + side, tint);
    }
  }

  return {
    tail,

    frame(cursor) {
      const done = Math.min(Math.floor(cursor), steps.length);
      const moving = steps[done];
      const t = moving ? cursor - done : 0;
      const finale = smooth(clamp((cursor - steps.length) / tail));
      // The head travels during the first half of a step and stamps during the second.
      const travel = smooth(clamp(t * 2));
      const press = moving ? Math.sin(Math.PI * clamp(t * 2 - 1)) : 0;
      const landed = press > 0.85 || t > 0.75;

      used.fill(0);
      const shown = first[done]! + (moving && landed ? moving.squares.length : 0);
      for (let index = 0; index < shown; index++) for (const corner of cornersOf[index]!) used[corner]!++;
      for (let index = 0; index < shown; index++) {
        const fresh = index >= first[done]!;
        stamp(index, fresh ? 0.3 * (1 - press) : 0, fresh ? 2.2 : 1 + 0.8 * finale);
      }
      bars.count = shown * 4;
      bars.instanceMatrix.needsUpdate = true;
      if (bars.instanceColor) bars.instanceColor.needsUpdate = true;

      for (const [index, { row, col }] of steps.entries()) {
        const heat = Math.min(1, used[index]! / busiest);
        const height = 0.25 + heat * 1.1 - (index === done ? 0.15 * press : 0);
        matrix.makeScale(1, height, 1).setPosition(xOf(col), 0, zOf(row));
        punches.setMatrixAt(index, matrix);
        tint.set(index < done ? brand.mist : brand.slate60);
        if (used[index]! > 0) tint.lerp(paints[0]!, 0.4 + 0.6 * heat).multiplyScalar(1 + heat * (0.6 + finale));
        punches.setColorAt(index, tint);
      }
      punches.instanceMatrix.needsUpdate = true;
      if (punches.instanceColor) punches.instanceColor.needsUpdate = true;

      // The press head glides from the last tree to the next one, then comes down on it.
      const from = steps[Math.max(0, done - 1)] ?? { row: 0, col: 0 };
      const to = moving ?? from;
      head.position.set(
        xOf(from.col + (to.col - from.col) * travel),
        REST - press * (REST - 1.2) + finale * 6,
        zOf(from.row + (to.row - from.row) * travel),
      );
      glow.intensity = 12 * press * (1 - finale);
      head.visible = steps.length > 0 && finale < 0.98;

      total.set(String(shown));
      const size = 1 + finale * 1.2;
      total.sprite.scale.set(6.4 * size, 2 * size, 1);
      total.sprite.position.set(0, 3 + finale * 3, -(rows * unit) / 2 - 1.5);

      ambient.intensity = 1.8 - 0.9 * finale;
      sun.intensity = 2 - 1.2 * finale;
      pipeline.bloom.strength = 0.25 + 0.3 * finale;

      if (!turned) {
        const orbit = 0.5 + (cursor / (steps.length + tail)) * 1.2;
        const radius = span * (1 - 0.55 * finale) * zoom;
        camera.position.set(Math.sin(orbit) * radius, span * (0.8 + 0.75 * finale) * zoom, Math.cos(orbit) * radius);
        camera.lookAt(controls.target);
      }
      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the whole plate in view.
      zoom = Math.max(1, 1.4 / camera.aspect);
      fog.near = span * 1.4 * zoom;
      fog.far = span * 3.2 * zoom;
      camera.updateProjectionMatrix();
    },

    dispose() {
      controls.dispose();
      pipeline.dispose();
    },
  };
};
