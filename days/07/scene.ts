import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { found, paints } from "./color.ts";
import { BARREL, SHOVEL, type How, type Placement, type Point, type Step } from "./solver.ts";

const HALL = new THREE.Color("#1e2427");
const PIPE = new THREE.Color("#c9a57c");
const FLOW = new THREE.Color("#ffd9a8");
/** Longer side of the floor plan, in scene units. */
const PLAN = 24;
const VALVE = 0.32;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

/** A two-line sprite: the location's name above, its coordinates below. Redrawn only when the text changes. */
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
    set(name: string, value: string) {
      const text = `${name}\n${value}`;
      if (text === shown) return;
      shown = text;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = "center";
      ctx.fillStyle = "#c9a57c";
      ctx.font = '600 72px "Plex Mono", monospace';
      ctx.fillText(name, 384, 84);
      ctx.fillStyle = "#ffd9a8";
      ctx.font = '600 120px "Plex Mono", monospace';
      ctx.fillText(value, 384, 240);
      texture.needsUpdate = true;
    },
  };
}

/** The boiler house: every location a valve on the floor plan, fed by pipes from the valves of its instructions. */
export const scene: Scene<Step> = (canvas, steps, invalidate) => {
  const tail = Math.ceil(steps.length * 0.25) + 30;

  // Valves in the order their locations are placed, with the step that places each one.
  const valvesOf: { placement: Placement; step: number }[] = steps.flatMap((step, index) =>
    step.placed.map((placement) => ({ placement, step: index })),
  );
  const firstValve = steps.map((_, index) => valvesOf.findIndex(({ step }) => step === index));
  const known = new Map<string, Point>(valvesOf.map(({ placement }) => [placement.name, placement.at]));
  // The location the part asks for is placed by the last step, which ends the run.
  const goal = [BARREL, SHOVEL]
    .map((name) => valvesOf.find(({ placement, step }) => step === steps.length - 1 && placement.name === name))
    .find((valve) => valve !== undefined);

  // The floor plan keeps the proportions of the coordinates; y of the document runs along z.
  const xs = valvesOf.map(({ placement }) => placement.at[0]);
  const ys = valvesOf.map(({ placement }) => placement.at[1]);
  const [minX, maxX, minY, maxY] = xs.length > 0 ? [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] : [0, 1, 0, 1];
  const scale = PLAN / Math.max(maxX - minX, maxY - minY, 1);
  const width = (maxX - minX) * scale;
  const depth = (maxY - minY) * scale;
  const span = Math.max(width, depth) + 4;
  const where = ([x, y]: Point, out: THREE.Vector3) =>
    out.set((x - minX) * scale - width / 2, 0.3, (y - minY) * scale - depth / 2);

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
  const plan = new THREE.Mesh(
    new THREE.BoxGeometry(width + 2, 0.3, depth + 2),
    new THREE.MeshStandardMaterial({ color: brand.slate80, roughness: 0.6, metalness: 0.3 }),
  );
  plan.position.y = 0.15;
  plan.receiveShadow = true;
  const grid = new THREE.GridHelper(Math.max(width, depth) + 2, 12, brand.slate60, brand.slate60);
  grid.position.y = 0.31;
  world.add(ambient, sun, floor, plan, grid);

  const valveShape = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
  valveShape.translate(0, 0.5, 0);
  const valves = new THREE.InstancedMesh(
    valveShape,
    new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.2, emissive: "#ffffff", emissiveIntensity: 0.05 }),
    Math.max(1, valvesOf.length),
  );
  valves.castShadow = true;
  valves.frustumCulled = false;
  world.add(valves);

  // Pipes run from each location an instruction needs to the one it describes.
  const pipeCount = steps.reduce((sum, step) => sum + step.pipes.length, 0);
  const pipePoints = new Float32Array(Math.max(1, pipeCount) * 2 * 3);
  const pipeColors = new Float32Array(Math.max(1, pipeCount) * 2 * 3);
  const pipeShape = new THREE.BufferGeometry();
  pipeShape.setAttribute("position", new THREE.BufferAttribute(pipePoints, 3));
  pipeShape.setAttribute("color", new THREE.BufferAttribute(pipeColors, 3));
  const pipes = new THREE.LineSegments(
    pipeShape,
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, toneMapped: false }),
  );
  pipes.frustumCulled = false;
  world.add(pipes);

  // The location the part asks for: a lit marker that rises over its valve once placed.
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45),
    new THREE.MeshStandardMaterial({ color: "#000000", emissive: found, emissiveIntensity: 2.5 }),
  );
  world.add(marker);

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

  const colors = Object.fromEntries(Object.entries(paints).map(([how, paint]) => [how, new THREE.Color(paint)])) as Record<How, THREE.Color>;
  const gold = new THREE.Color(found);
  const matrix = new THREE.Matrix4();
  const still = new THREE.Quaternion();
  const place = new THREE.Vector3();
  const stretch = new THREE.Vector3();
  const tint = new THREE.Color();
  const old = new THREE.Color();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const heightOf = (valve: number) => 0.5 + (1.2 * valve) / Math.max(1, valvesOf.length);
  let zoom = 1;

  const placeValve = (valve: number, rise: number, glow: number) => {
    const { placement } = valvesOf[valve]!;
    where(placement.at, place);
    const isGoal = valvesOf[valve] === goal;
    const size = isGoal ? VALVE * 1.6 : VALVE;
    stretch.set(size, Math.max(0.001, heightOf(valve) * rise), size);
    valves.setMatrixAt(valve, matrix.compose(place, still, stretch));
    tint.copy(isGoal ? gold : colors[placement.how]).multiplyScalar(glow);
    valves.setColorAt(valve, tint);
  };

  /** Writes the pipes of step `index`, drawn up to `flow` from their sources; returns the next free segment. */
  const placePipes = (index: number, segment: number, flow: number, color: THREE.Color) => {
    for (const [source, sink] of steps[index]!.pipes) {
      where(known.get(source)!, from);
      where(known.get(sink)!, to);
      from.y = to.y = 0.34;
      from.toArray(pipePoints, segment * 6);
      from.lerp(to, flow).toArray(pipePoints, segment * 6 + 3);
      color.toArray(pipeColors, segment * 6);
      color.toArray(pipeColors, segment * 6 + 3);
      segment++;
    }
    return segment;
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
      screen.sprite.position.set(0, 4 + finale, -depth / 2 - 2);
      const size = 1 + finale * 0.4;
      screen.sprite.scale.set(8 * size, 3 * size, 1);

      if (!step || cursor <= 0) {
        valves.count = 0;
        pipeShape.setDrawRange(0, 0);
        marker.visible = false;
        screen.set(goal?.placement.name ?? "", "?");
        pipeline.render();
        return;
      }
      // Pipes fill for the first 60% of a step, then its valves rise; a step with no pipes only rises.
      const t = clamp(cursor - index);
      const piped = step.pipes.length > 0;
      const flow = piped ? smooth(clamp(t / 0.6)) : 1;
      const rise = piped ? smooth(clamp((t - 0.6) / 0.4)) : smooth(t);

      let segment = 0;
      old.copy(PIPE).multiplyScalar(0.55 * (1 - finale * 0.5));
      const first = firstValve[index]!;
      for (let valve = 0; valve < first; valve++) placeValve(valve, 1, glow);
      for (let i = 0; i < index; i++) segment = placePipes(i, segment, 1, old);
      const last = first + step.placed.length;
      for (let valve = first; valve < last; valve++) placeValve(valve, rise, glow * (1 + 1.2 * (1 - rise)));
      segment = placePipes(index, segment, flow, FLOW);
      valves.count = last;
      valves.instanceMatrix.needsUpdate = true;
      if (valves.instanceColor) valves.instanceColor.needsUpdate = true;
      pipeShape.setDrawRange(0, segment * 2);
      pipeShape.attributes.position!.needsUpdate = true;
      pipeShape.attributes.color!.needsUpdate = true;

      const goalValve = goal ? valvesOf.indexOf(goal) : -1;
      const lit = goal !== undefined && goalValve < last;
      marker.visible = lit && (goalValve < first || rise > 0);
      if (lit) {
        const height = goalValve < first ? 1 : rise;
        where(goal.placement.at, marker.position);
        marker.position.y = 0.3 + heightOf(goalValve) * height + 0.7 + finale * 0.8;
        marker.rotation.y = cursor * 0.8;
        marker.scale.setScalar(height * (1 + finale * 0.6));
      }

      const shown = lit ? goal.placement : step.placed[0]!;
      screen.set(shown.name, rise > 0 ? shown.at.join(",") : "…");

      ambient.intensity = 1.8 - 0.9 * finale;
      sun.intensity = 2 - 1.2 * finale;
      pipeline.bloom.strength = 0.25 + 0.3 * finale;

      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the whole plan in view.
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
