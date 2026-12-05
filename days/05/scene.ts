import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { ramp, shadeOf } from "./color.ts";
import { LIMIT, type Step } from "./solver.ts";

const HALL = new THREE.Color("#1e2427");
const ARC = new THREE.Color("#ffd9a8");
/** Swatches per side of the board: hundreds along z, tens and units along x. */
const SIDE = 100;
const CELL = 0.22;
const BOARD = SIDE * CELL;
/** Points along an arc. */
const SEGMENTS = 48;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

/** Swatch of a number; numbers past four digits, possible in part 1, have none. */
function cellOf(value: bigint, out: THREE.Vector3): boolean {
  if (value > LIMIT) return false;
  const n = Number(value);
  out.set(((n % SIDE) - (SIDE - 1) / 2) * CELL, 0, (Math.floor(n / SIDE) - (SIDE - 1) / 2) * CELL);
  return true;
}

/** A two-line sprite: the button pressed above, the number on screen below. Redrawn only when the text changes. */
function display() {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 288;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, toneMapped: false }),
  );
  let shown = "";
  return {
    sprite,
    set(button: string, value: string) {
      const text = `${button}\n${value}`;
      if (text === shown) return;
      shown = text;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = "center";
      ctx.fillStyle = "#c9a57c";
      ctx.font = '600 72px "Plex Mono", monospace';
      ctx.fillText(button, 384, 84);
      ctx.fillStyle = "#ffd9a8";
      ctx.font = '600 150px "Plex Mono", monospace';
      ctx.fillText(value, 384, 250);
      texture.needsUpdate = true;
    },
  };
}

/** The paint line: one swatch per number the screen can show, painted when a press first reaches it. */
export const scene: Scene<Step> = (canvas, steps, invalidate) => {
  const tail = Math.ceil(steps.length * 0.25) + 30;
  const span = BOARD + 4;

  const world = new THREE.Scene();
  world.background = HALL;
  const fog = new THREE.Fog(HALL, span * 1.6, span * 3.6);
  world.fog = fog;
  const ambient = new THREE.HemisphereLight("#e2e8ea", "#2a3034", 1.8);
  const sun = new THREE.DirectionalLight("#fff3e0", 2);
  sun.position.set(span * 0.4, span, span * 0.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.1, far: span * 4 });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(span * 10, span * 10),
    new THREE.MeshStandardMaterial({ color: brand.slate, roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(BOARD + 0.6, 0.3, BOARD + 0.6),
    new THREE.MeshStandardMaterial({ color: brand.slate80, roughness: 0.6, metalness: 0.3 }),
  );
  board.position.y = 0.15;
  board.receiveShadow = true;
  // One line every ten swatches: a block of the grid holds ten consecutive tens.
  const grid = new THREE.GridHelper(BOARD, 10, brand.slate60, brand.slate60);
  grid.position.y = 0.31;
  world.add(ambient, sun, floor, board, grid);

  // Index 0 is the number 0, on screen before any press; step i paints index i + 1.
  const swatchShape = new THREE.BoxGeometry(1, 1, 1);
  swatchShape.translate(0, 0.5, 0);
  const swatches = new THREE.InstancedMesh(
    swatchShape,
    new THREE.MeshStandardMaterial({ roughness: 0.5, emissive: "#ffffff", emissiveIntensity: 0.05 }),
    steps.length + 1,
  );
  swatches.castShadow = true;
  swatches.frustumCulled = false;
  world.add(swatches);

  // The arc of the current press, from the number on screen to the one it reaches.
  const arcPoints = new Float32Array((SEGMENTS + 1) * 3);
  const arcShape = new THREE.BufferGeometry();
  arcShape.setAttribute("position", new THREE.BufferAttribute(arcPoints, 3));
  const arcMaterial = new THREE.LineBasicMaterial({ color: ARC, transparent: true, toneMapped: false });
  const arc = new THREE.Line(arcShape, arcMaterial);
  arc.frustumCulled = false;
  const puck = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 16, 12),
    new THREE.MeshStandardMaterial({ color: "#000000", emissive: brand.amber, emissiveIntensity: 3 }),
  );
  world.add(arc, puck);

  const screen = display();
  world.add(screen.sprite);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, span * 8);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = 1.35;
  controls.target.set(0, 0, 0);
  let turned = false;
  controls.addEventListener("start", () => {
    turned = true;
  });
  controls.addEventListener("change", invalidate);

  const pipeline = createPipeline(canvas, world, camera);

  const paints = ramp.map((paint) => new THREE.Color(paint));
  const start = new THREE.Color(brand.mist);
  const matrix = new THREE.Matrix4();
  const still = new THREE.Quaternion();
  const place = new THREE.Vector3();
  const stretch = new THREE.Vector3();
  const tint = new THREE.Color();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const lift = new THREE.Vector3();
  const point = new THREE.Vector3();
  const curve = new THREE.QuadraticBezierCurve3(from, lift, to);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const width = CELL * 0.82;
  const heightOf = (presses: number) => 0.12 + 0.05 * presses;
  let zoom = 1;

  const placeSwatch = (index: number, value: bigint, height: number, color: THREE.Color) => {
    if (!cellOf(value, place)) {
      swatches.setMatrixAt(index, hidden);
      return;
    }
    place.y = 0.3;
    stretch.set(width, Math.max(0.001, height), width);
    swatches.setMatrixAt(index, matrix.compose(place, still, stretch));
    swatches.setColorAt(index, color);
  };

  return {
    tail,

    frame(cursor) {
      // Step k plays while the cursor runs from k to k + 1, as the report expects; a whole cursor shows the step just finished.
      const index = Math.max(0, Math.min(steps.length - 1, Math.ceil(cursor) - 1));
      const step = steps[index];
      const finale = smooth(clamp((cursor - steps.length) / tail));
      const glow = 1 + 0.5 * finale;
      if (!turned) {
        const orbit = 0.5 + (cursor / (steps.length + tail)) * 1.1;
        const distance = span * 1.15 * zoom;
        camera.position.set(Math.sin(orbit) * distance, span * 0.85 * zoom, Math.cos(orbit) * distance);
        camera.lookAt(controls.target);
      }
      placeSwatch(0, 0n, heightOf(0), tint.copy(start).multiplyScalar(glow));
      if (!step || cursor <= 0) {
        swatches.count = 1;
        swatches.instanceMatrix.needsUpdate = true;
        if (swatches.instanceColor) swatches.instanceColor.needsUpdate = true;
        arc.visible = false;
        puck.visible = false;
        screen.set("", "0");
        screen.sprite.position.set(0, 4, -BOARD / 2 - 1);
        screen.sprite.scale.set(8, 3, 1);
        pipeline.render();
        return;
      }
      // A press draws its arc for the first 60% of its time, then paints the swatch it reaches.
      const t = clamp(cursor - index);
      const travel = smooth(clamp(t / 0.6));
      const paint = smooth(clamp((t - 0.6) / 0.4));

      for (let i = 0; i < index; i++) {
        const { value, presses } = steps[i]!;
        placeSwatch(i + 1, value, heightOf(presses), tint.copy(paints[shadeOf(presses)]!).multiplyScalar(glow));
      }
      const { value, presses, labels, button } = step;
      // The newest swatch rises from the board as it is painted, brighter for a moment.
      tint.copy(paints[shadeOf(presses)]!).multiplyScalar(glow * (1 + 1.2 * (1 - paint)));
      placeSwatch(index + 1, value, heightOf(presses) * paint, tint);
      swatches.count = index + 2;
      swatches.instanceMatrix.needsUpdate = true;
      if (swatches.instanceColor) swatches.instanceColor.needsUpdate = true;

      const visible = cellOf(step.from, from) && cellOf(value, to);
      arc.visible = visible && finale < 0.98;
      puck.visible = arc.visible && paint < 1;
      if (visible) {
        from.y = to.y = 0.3 + heightOf(presses);
        lift.addVectors(from, to).multiplyScalar(0.5);
        lift.y += 0.8 + from.distanceTo(to) * 0.35;
        const drawn = Math.max(1, Math.round(SEGMENTS * travel));
        for (let i = 0; i <= SEGMENTS; i++) {
          curve.getPoint(Math.min(i, drawn) / SEGMENTS, point);
          point.toArray(arcPoints, i * 3);
        }
        arcShape.attributes.position!.needsUpdate = true;
        arcShape.setDrawRange(0, drawn + 1);
        arcMaterial.opacity = 1 - paint * 0.6;
        curve.getPoint(travel, puck.position);
      }

      screen.set(labels[button]!, String(paint > 0 ? value : step.from));
      const size = 1 + finale * 0.4;
      screen.sprite.scale.set(8 * size, 3 * size, 1);
      screen.sprite.position.set(0, 4 + finale, -BOARD / 2 - 1);


      ambient.intensity = 1.8 - 0.9 * finale;
      sun.intensity = 2 - 1.2 * finale;
      pipeline.bloom.strength = 0.25 + 0.3 * finale;

      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the whole board in view.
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
