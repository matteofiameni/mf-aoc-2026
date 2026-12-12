import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { belt, crate, open, parcel, route, shut } from "./color.ts";
import { LEVELS, type Step } from "./solver.ts";

const HALL = new THREE.Color("#182024");
const SLAB = "#24333a";
/** Side of the floor plan, in scene units; the rack stands behind it. */
const PLAN = 16;
const RACK_Z = -PLAN / 2 - 2.2;
const SHELF = 0.62;
/** Offsets of the sides, in rows and columns: left, right, top, bottom. */
const DR = [0, 0, -1, 1];
const DC = [-1, 1, 0, 0];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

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
 * The shipping floor. In front, the floor plan of the block being composed: one tile per room of
 * its template, crates stacked where a tile is a solid block, and belts from the middle of every
 * other tile to the sides whose doorways lead somewhere. The shortest ways between the block's
 * own doorways light their belts, and a parcel rides the longest of them; the doorways of the
 * outer walls are gates, green where they lead somewhere. Behind it a rack holds a pallet per
 * block, one shelf per level, as tall as the block's longest way on a logarithmic scale. The
 * finale is the root after the last expansion, with the parcel crossing it from left to right.
 */
export const scene: Scene<Step> = (canvas, steps, invalidate) => {
  const tail = Math.ceil(steps.length * 0.15) + 40;
  const n = Math.max(1, steps[0] ? Math.round(Math.sqrt(steps[0].tiles.length)) : 1);
  const cell = PLAN / n;
  const span = PLAN + 8;
  const rooms = Math.max(1, Math.round(steps.filter((step) => step.kind === "block").length / LEVELS));

  const world = new THREE.Scene();
  world.background = HALL;
  const fog = new THREE.Fog(HALL, span * 2, span * 5);
  world.fog = fog;
  const ambient = new THREE.HemisphereLight("#dfeef3", "#273136", 1.7);
  const sun = new THREE.DirectionalLight("#f4f8ff", 1.8);
  sun.position.set(span * 0.3, span, span * 0.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.1, far: span * 4 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(span * 12, span * 12), new THREE.MeshStandardMaterial({ color: brand.slate, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(PLAN + cell * 0.8, 0.1, PLAN + cell * 0.8), new THREE.MeshStandardMaterial({ color: SLAB, roughness: 0.4, metalness: 0.1 }));
  slab.position.y = 0.05;
  slab.receiveShadow = true;
  world.add(ambient, sun, ground, slab);
  const top = 0.1;

  const matrix = new THREE.Matrix4();
  const still = new THREE.Quaternion();
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const colour = new THREE.Color();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const centre = (tile: number, out: THREE.Vector3) => out.set(((tile % n) - (n - 1) / 2) * cell, top, (Math.floor(tile / n) - (n - 1) / 2) * cell);

  // Crates on solid tiles, a hub and four belt arms on the others.
  const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(cell * 0.86, 1, cell * 0.86), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.75 }), n * n);
  const hubs = new THREE.InstancedMesh(new THREE.CylinderGeometry(cell * 0.2, cell * 0.2, cell * 0.08, 16), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.5, metalness: 0.3 }), n * n);
  const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(cell * 0.5, cell * 0.05, cell * 0.24), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, metalness: 0.2 }), n * n * 4);
  crates.castShadow = crates.receiveShadow = true;
  hubs.receiveShadow = arms.receiveShadow = true;
  world.add(crates, hubs, arms);

  // Gates at the doorways of the outer walls, at the middle of each side as in every input.
  const gates = new THREE.InstancedMesh(new THREE.BoxGeometry(cell * 0.3, cell * 0.7, cell * 0.9), new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), 4);
  world.add(gates);

  // The parcel.
  const box = new THREE.Mesh(new THREE.BoxGeometry(cell * 0.6, cell * 0.5, cell * 0.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(parcel).multiplyScalar(3), toneMapped: false }));
  box.castShadow = true;
  world.add(box);

  // The rack: a shelf per level, a pallet per block.
  const blockIndex: number[] = [];
  let made = 0;
  for (const step of steps) blockIndex.push(step.kind === "block" ? made++ : -1);
  const pitch = Math.min(0.42, PLAN / rooms);
  const shelves = new THREE.InstancedMesh(new THREE.BoxGeometry(rooms * pitch + 0.3, 0.05, 1.1), new THREE.MeshStandardMaterial({ color: "#3b4a51", roughness: 0.6, metalness: 0.4 }), LEVELS);
  for (let level = 0; level < LEVELS; level++) shelves.setMatrixAt(level, matrix.makeTranslation(0, top + level * SHELF, RACK_Z));
  shelves.receiveShadow = true;
  const pallets = new THREE.InstancedMesh(new THREE.BoxGeometry(pitch * 0.8, 1, 0.8), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 }), Math.max(1, made));
  pallets.castShadow = true;
  world.add(shelves, pallets);
  const longest = steps.map((step) => Math.max(0, ...step.routes.map((r) => r.steps)));
  const scaleTop = Math.log10(Math.max(10, ...longest));
  const palletHeight = (i: number) => 0.06 + 0.44 * (longest[i]! > 0 ? Math.log10(longest[i]!) / scaleTop : 0);
  const pallet = (i: number, out: THREE.Vector3) => {
    const b = blockIndex[i]!;
    return out.set(((b % rooms) - (rooms - 1) / 2) * pitch, top + Math.floor(b / rooms) * SHELF + 0.025, RACK_Z);
  };

  const CRATE = new THREE.Color(crate);
  const BELT = new THREE.Color(belt);
  const ROUTE = new THREE.Color(route);
  const OPEN = new THREE.Color(open);
  const SHUT = new THREE.Color(shut);

  /** Polyline of the parcel for a step: through the doorways of its longest way, by the middle of each tile. */
  const pathOf = (step: Step) => {
    const way = step.routes.reduce<Step["routes"][number] | undefined>((best, r) => (!best || r.steps > best.steps ? r : best), undefined);
    const points: THREE.Vector3[] = [];
    if (!way) return { points, lengths: [0] };
    const door = (code: number) => {
      const tile = code >> 2;
      const side = code & 3;
      const p = centre(tile, new THREE.Vector3());
      p.x += DC[side]! * cell * 0.5;
      p.z += DR[side]! * cell * 0.5;
      return p;
    };
    for (let i = 0; i < way.doors.length; i++) {
      const code = way.doors[i]!;
      if (i > 0 && way.doors[i - 1]! >> 2 === code >> 2) points.push(centre(code >> 2, new THREE.Vector3()));
      points.push(door(code));
    }
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! + points[i]!.distanceTo(points[i - 1]!));
    return { points, lengths };
  };

  let path = { points: [] as THREE.Vector3[], lengths: [0] };
  /** Draws the floor plan of a step. */
  const drawPlan = (step: Step | undefined) => {
    const lit = new Set<number>();
    if (step) for (const r of step.routes) for (const code of r.doors) lit.add(code);
    for (let tile = 0; tile < n * n; tile++) {
      const mask = step ? step.tiles[tile]! : 0;
      centre(tile, at);
      if (!step || mask === 0) {
        const rise = cell * (0.35 + 0.35 * ((((tile + 7) * 2654435761) >>> 0) / 4294967296));
        at.y = top + rise / 2;
        crates.setMatrixAt(tile, step ? matrix.compose(at, still, size.set(1, rise, 1)) : hidden);
        crates.setColorAt(tile, colour.copy(CRATE).multiplyScalar(0.8 + 0.4 * (((tile * 40503) % 97) / 97)));
        hubs.setMatrixAt(tile, hidden);
        for (let side = 0; side < 4; side++) arms.setMatrixAt(tile * 4 + side, hidden);
        continue;
      }
      crates.setMatrixAt(tile, hidden);
      const busy = [0, 1, 2, 3].some((side) => lit.has(tile * 4 + side));
      at.y = top + cell * 0.04;
      hubs.setMatrixAt(tile, matrix.compose(at, still, size.set(1, 1, 1)));
      hubs.setColorAt(tile, busy ? colour.copy(ROUTE).multiplyScalar(1.6) : colour.copy(BELT).multiplyScalar(1.2));
      for (let side = 0; side < 4; side++) {
        if (!(mask & (1 << side))) {
          arms.setMatrixAt(tile * 4 + side, hidden);
          continue;
        }
        centre(tile, at);
        at.x += DC[side]! * cell * 0.25;
        at.z += DR[side]! * cell * 0.25;
        at.y = top + cell * 0.025;
        arms.setMatrixAt(tile * 4 + side, matrix.compose(at, side < 2 ? still : turn, size.set(1, 1, 1)));
        arms.setColorAt(tile * 4 + side, lit.has(tile * 4 + side) ? colour.copy(ROUTE).multiplyScalar(1.5) : BELT);
      }
    }
    const h = (n - 1) / 2;
    const middle = [h * n, h * n + n - 1, h, (n - 1) * n + h];
    for (let side = 0; side < 4; side++) {
      centre(middle[side]!, at);
      at.x += DC[side]! * cell * 0.62;
      at.z += DR[side]! * cell * 0.62;
      at.y = top + cell * 0.35;
      gates.setMatrixAt(side, matrix.compose(at, side < 2 ? still : turn, size.set(1, 1, 1)));
      const live = step?.ports.some((port) => port.side === side) ?? false;
      gates.setColorAt(side, live ? colour.copy(OPEN).multiplyScalar(1.6) : SHUT);
    }
    for (const mesh of [crates, hubs, arms, gates]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    path = step ? pathOf(step) : { points: [], lengths: [0] };
  };

  /** Pallets of the blocks composed up to a step, the latest one glowing. */
  const drawRack = (done: number) => {
    for (let i = 0; i < steps.length; i++) {
      const b = blockIndex[i]!;
      if (b < 0) continue;
      if (i >= done) {
        pallets.setMatrixAt(b, hidden);
        continue;
      }
      const height = palletHeight(i);
      pallet(i, at).y += height / 2;
      pallets.setMatrixAt(b, matrix.compose(at, still, size.set(1, height, 1)));
      const solid = steps[i]!.routes.length === 0;
      pallets.setColorAt(b, solid ? colour.copy(CRATE).multiplyScalar(0.7) : i === done - 1 ? colour.copy(ROUTE).multiplyScalar(2) : colour.copy(ROUTE).multiplyScalar(0.7));
    }
    pallets.instanceMatrix.needsUpdate = true;
    if (pallets.instanceColor) pallets.instanceColor.needsUpdate = true;
  };

  const caption = label(1400, 84, "#dadcdd");
  caption.sprite.scale.set(10, 0.84, 1);
  caption.sprite.position.set(0, 1.6, PLAN / 2 + 1.6);
  const banner = label(1600, 120, "#ffd9a8");
  banner.sprite.scale.set(13, 1.37, 1);
  world.add(caption.sprite, banner.sprite);
  const final = steps.at(-1);
  const answer = final?.kind === "cross" ? final.routes[0]!.steps : 0;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, span * 10);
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
  let drawn = -2;

  return {
    tail,

    frame(cursor) {
      // Step k plays while the cursor runs from k to k + 1; a whole cursor shows the step just finished.
      const index = Math.max(0, Math.min(steps.length - 1, Math.ceil(cursor) - 1));
      const started = cursor > 0;
      const t = started ? clamp(cursor - index) : 0;
      const finale = smooth(clamp((cursor - steps.length) / tail));
      const step = started ? steps[index] : undefined;

      const target = started ? index : -1;
      if (drawn !== target) {
        drawPlan(step);
        drawRack(started ? index + 1 : 0);
        drawn = target;
      }

      // The parcel rides the longest way of the step; in the finale it crosses the workshop again.
      const { points, lengths } = path;
      const total = lengths.at(-1)!;
      box.visible = points.length > 1;
      if (box.visible) {
        const ride = step?.kind === "cross" && cursor >= steps.length ? clamp(finale * 1.15) : smooth(t);
        const goal = ride * total;
        let i = 1;
        while (i < lengths.length - 1 && lengths[i]! < goal) i++;
        const piece = lengths[i]! - lengths[i - 1]!;
        box.position.lerpVectors(points[i - 1]!, points[i]!, piece > 0 ? (goal - lengths[i - 1]!) / piece : 0);
        box.position.y = top + cell * 0.32;
        box.rotation.y = ride * Math.PI * 2;
      }

      caption.set(step ? (step.kind === "cross" ? `Room ${step.room}, the whole workshop` : `Room ${step.room}, level ${step.level} of ${LEVELS}`) : "");
      caption.sprite.visible = step !== undefined && finale < 0.5;
      banner.set(`${answer.toLocaleString("en-US")} steps across`);
      banner.sprite.visible = finale > 0.05;
      (banner.sprite.material as THREE.SpriteMaterial).opacity = finale;
      banner.sprite.position.set(0, 3 + finale * 0.6, 0);

      if (!turned) {
        const orbit = -0.35 + (cursor / (steps.length + tail)) * 0.6;
        const reach = span * 0.74;
        const distance = reach * 1.2 * zoom;
        const lookZ = -2;
        controls.target.set(0, 0, lookZ);
        camera.position.set(Math.sin(orbit) * distance, reach * 1.45 * zoom, lookZ + Math.cos(orbit) * distance);
        camera.lookAt(controls.target);
      }

      ambient.intensity = 1.7 - 0.6 * finale;
      sun.intensity = 1.8 - 0.8 * finale;
      pipeline.bloom.strength = 0.25 + 0.35 * finale;
      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the floor in view.
      zoom = Math.max(1, 1.5 / camera.aspect);
      fog.near = span * 2 * zoom;
      fog.far = span * 5 * zoom;
      camera.updateProjectionMatrix();
    },

    dispose() {
      controls.dispose();
      pipeline.dispose();
    },
  };
};
