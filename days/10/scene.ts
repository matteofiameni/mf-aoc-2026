import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { ice, paintOf, safe } from "./color.ts";
import { createFloor } from "./floor.ts";
import { CRYSTAL, type Step } from "./solver.ts";

const HALL = new THREE.Color("#182024");
const SLAB = "#24333a";
const SAFE = new THREE.Color(safe);
/** Larger side of the whole floor, in scene units, and the gap between regions, in tiles. */
const PLAN = 18;
const GAP = 3;
/** Offsets of the instructions, in rows and columns: up, down, left, right. */
const DR = [-1, 1, 0, 0];
const DC = [0, 0, -1, 1];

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
 * The wrapping floor: one slab per region, one under the other, with crystals of ice for walls,
 * a pad on every shelter and a robot on every start. Part 1 drives one robot at a time; part 2
 * drives every robot of a region at once, and a robot with a crystal in the way bumps against
 * it. Each cell a robot enters keeps a trail in the paint of its region; a robot on a shelter
 * glows green. The camera follows the region at work and pulls back for the finale.
 */
export const scene: Scene<Step> = (canvas, steps, invalidate) => {
  const before = createFloor(steps);
  const after = createFloor(steps);
  const { regions } = after;
  const tail = Math.ceil(steps.length * 0.2) + 30;

  // Regions centred across, stacked down the floor.
  const across = Math.max(1, ...regions.map((region) => region.width));
  const down = regions.reduce((sum, region) => sum + region.height, 0) + GAP * Math.max(0, regions.length - 1);
  const cell = PLAN / Math.max(across, down, 1);
  const span = Math.max(across, down) * cell;
  const tops: number[] = [];
  regions.reduce((row, region) => {
    tops.push(row);
    return row + region.height + GAP;
  }, 0);
  const centre = (region: number, index: number, out: THREE.Vector3) => {
    const { width } = regions[region]!;
    return out.set(((index % width) - (width - 1) / 2) * cell, 0, (tops[region]! + Math.floor(index / width) - (down - 1) / 2) * cell);
  };
  const views = regions.map((region, i) => ({
    x: 0,
    z: (tops[i]! + region.height / 2 - down / 2) * cell,
    reach: Math.max(region.width * cell * 0.75, region.height * cell * 1.1, span * 0.18),
  }));
  const whole = { x: 0, z: 0, reach: span * 0.72 };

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
  world.add(ambient, sun, ground);
  const slabMaterial = new THREE.MeshStandardMaterial({ color: SLAB, roughness: 0.4, metalness: 0.1 });
  regions.forEach((region, i) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(region.width * cell + cell * 0.6, 0.1, region.height * cell + cell * 0.6), slabMaterial);
    slab.position.set(0, 0.05, views[i]!.z);
    slab.receiveShadow = true;
    world.add(slab);
  });
  const top = 0.1;

  const matrix = new THREE.Matrix4();
  const still = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const colour = new THREE.Color();

  // Crystals of a seeded height, pads on the shelters.
  let crystalCount = 0;
  let shelterCount = 0;
  for (const region of regions) {
    for (const row of region.rows) for (const tile of row) if (tile === CRYSTAL) crystalCount++;
    shelterCount += region.shelters.size;
  }
  const crystals = new THREE.InstancedMesh(
    new THREE.BoxGeometry(cell * 0.94, 1, cell * 0.94),
    new THREE.MeshStandardMaterial({ color: ice, roughness: 0.15, metalness: 0.05, emissive: "#1d4a5a", emissiveIntensity: 0.5 }),
    Math.max(1, crystalCount),
  );
  const pads = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(cell * 0.42, cell * 0.42, cell * 0.08, 20),
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.5 }),
    Math.max(1, shelterCount),
  );
  /** Pad instance of each shelter, by region. */
  const padOf = regions.map(() => new Map<number, number>());
  let k = 0;
  let p = 0;
  regions.forEach((region, i) => {
    region.rows.forEach((row, r) =>
      [...row].forEach((tile, c) => {
        const index = r * region.width + c;
        if (tile === CRYSTAL) {
          const rise = cell * (0.28 + 0.22 * (((index * 2654435761 + i * 97) >>> 0) / 4294967296));
          centre(i, index, at).y = top + rise / 2;
          crystals.setMatrixAt(k++, matrix.compose(at, still, size.set(1, rise, 1)));
        } else if (region.shelters.has(index)) {
          centre(i, index, at).y = top + cell * 0.04;
          padOf[i]!.set(index, p);
          pads.setMatrixAt(p++, matrix.setPosition(at));
        }
      }),
    );
  });
  crystals.castShadow = crystals.receiveShadow = true;
  pads.receiveShadow = true;
  world.add(crystals, pads);

  // Trails: a flat tile per cell entered, deeper in paint the more often.
  const firstOf: number[] = [];
  let open = 0;
  for (const region of regions) {
    firstOf.push(open);
    open += region.height * region.width;
  }
  const trails = new THREE.InstancedMesh(
    new THREE.BoxGeometry(cell * 0.9, 0.004, cell * 0.9),
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8 }),
    Math.max(1, open),
  );
  trails.frustumCulled = false;
  trails.receiveShadow = true;
  world.add(trails);
  const paint = regions.map((_, i) => new THREE.Color(paintOf(i)));
  const drawTrails = (region: number) => {
    const visits = after.visits[region]!;
    for (let index = 0; index < visits.length; index++) {
      const n = visits[index]!;
      if (n === 0) {
        trails.setMatrixAt(firstOf[region]! + index, matrix.makeScale(0, 0, 0));
        continue;
      }
      centre(region, index, at).y = top + 0.004;
      trails.setMatrixAt(firstOf[region]! + index, matrix.compose(at, still, size.set(1, 1, 1)));
      trails.setColorAt(firstOf[region]! + index, colour.copy(paint[region]!).multiplyScalar(0.35 + 0.15 * Math.min(n, 4)));
    }
  };

  // Robots: a body and a dome per robot.
  const robotCount = regions.reduce((sum, region) => sum + region.starts.length, 0);
  const bodies = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(cell * 0.4, cell * 0.44, cell * 0.8, 18),
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35, metalness: 0.4 }),
    Math.max(1, robotCount),
  );
  const domes = new THREE.InstancedMesh(
    new THREE.SphereGeometry(cell * 0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    // Unlit and past white, so the bloom gives every robot a glow that shows from afar.
    new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }),
    Math.max(1, robotCount),
  );
  bodies.castShadow = domes.castShadow = true;
  bodies.frustumCulled = domes.frustumCulled = false;
  world.add(bodies, domes);
  const robotBase = regions.map((_, i) => regions.slice(0, i).reduce((sum, region) => sum + region.starts.length, 0));
  const writeRobot = (slot: number, position: THREE.Vector3, tint: THREE.Color, glow: number) => {
    at.copy(position).y = top + cell * 0.4;
    bodies.setMatrixAt(slot, matrix.compose(at, still, size.set(1, 1, 1)));
    bodies.setColorAt(slot, colour.copy(tint).multiplyScalar(glow));
    at.y = top + cell * 0.8;
    domes.setMatrixAt(slot, matrix.compose(at, still, size));
    domes.setColorAt(slot, colour.copy(tint).multiplyScalar(glow * 1.8));
  };

  // The product, for the finale.
  const totals = regions.map(() => 0);
  for (const step of steps) if (step.kind === "move" || step.kind === "broadcast") totals[step.region]!++;
  const product = totals.reduce((a, b) => a * b, 1);
  /** Region on view at each step, and the step where each region starts. */
  const regionAt = steps.map((step) => (step.kind === "regions" ? 0 : step.region));
  const startOf = regions.map((_, i) => Math.max(0, regionAt.indexOf(i)));
  const lengthOf = regions.map((_, i) => regionAt.filter((r) => r === i).length);

  const banner = label(1600, 120, "#ffd9a8");
  banner.sprite.scale.set(12, 1.26, 1);
  world.add(banner.sprite);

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
  let drawn = -1;
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const look = { x: 0, z: 0, reach: 0 };

  return {
    tail,

    frame(cursor) {
      // Step k plays while the cursor runs from k to k + 1; a whole cursor shows the step just finished.
      const index = Math.max(0, Math.min(steps.length - 1, Math.ceil(cursor) - 1));
      const started = cursor > 0;
      const t = started ? clamp(cursor - index) : 0;
      const finale = smooth(clamp((cursor - steps.length) / tail));
      const target = started ? index + 1 : 0;
      const step = started ? steps[index] : undefined;

      if (drawn !== target) {
        const rewound = target < drawn || drawn < 0;
        const touched = new Set<number>();
        if (!rewound) for (let i = drawn; i < target; i++) if (steps[i]!.kind !== "regions") touched.add(regionAt[i]!);
        before.seek(started ? index : 0);
        after.seek(target);
        for (const region of rewound ? regions.keys() : touched) drawTrails(region);
        trails.instanceMatrix.needsUpdate = true;
        if (trails.instanceColor) trails.instanceColor.needsUpdate = true;
        drawn = target;
      }

      // Robots: the step's region slides from before to after; a robot that cannot move bumps.
      const ease = smooth(t);
      regions.forEach((region, i) => {
        const playing = step && step.kind !== "regions" && step.kind !== "plan" && step.region === i && finale === 0;
        after.positions[i]!.forEach((spot, robot) => {
          const was = before.positions[i]![robot]!;
          const home = region.shelters.has(playing ? (ease > 0.5 ? spot : was) : spot);
          centre(i, spot, to);
          if (playing && (step.kind === "broadcast" || step.robot === robot)) {
            centre(i, was, from);
            if (was === spot) {
              const nudge = Math.sin(Math.PI * t) * cell * 0.18;
              from.x += DC[step.dir]! * nudge;
              from.z += DR[step.dir]! * nudge;
              to.copy(from);
            } else to.lerpVectors(from, to, ease);
          }
          const pulse = finale > 0 ? 1 + 2 * Math.sin(Math.PI * clamp(finale * 1.2)) : 1;
          writeRobot(robotBase[i]! + robot, to, home ? SAFE : paint[i]!, home ? 1.8 * pulse : 1.5);
        });
        for (const [shelter, pad] of padOf[i]!) {
          const occupied = after.positions[i]!.includes(shelter);
          pads.setColorAt(pad, colour.copy(SAFE).multiplyScalar(occupied ? 1.4 : 0.35));
        }
      });
      bodies.instanceMatrix.needsUpdate = domes.instanceMatrix.needsUpdate = true;
      if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
      if (domes.instanceColor) domes.instanceColor.needsUpdate = true;
      if (pads.instanceColor) pads.instanceColor.needsUpdate = true;

      // Camera: glides to each region as it starts, and back to the whole floor for the finale.
      if (!turned) {
        const region = started ? regionAt[index]! : 0;
        const view = views[region] ?? whole;
        const previous = region > 0 ? views[region - 1]! : whole;
        const glide = smooth(clamp((cursor - startOf[region]!) / Math.max(2, Math.min(lengthOf[region]! * 0.3, steps.length * 0.03))));
        look.x = previous.x + (view.x - previous.x) * glide;
        look.z = previous.z + (view.z - previous.z) * glide;
        look.reach = previous.reach + (view.reach - previous.reach) * glide;
        look.x += (whole.x - look.x) * finale;
        look.z += (whole.z - look.z) * finale;
        look.reach += (whole.reach - look.reach) * finale;
        const orbit = 0.3 + (cursor / (steps.length + tail)) * 0.5;
        const distance = look.reach * 1.25 * zoom;
        controls.target.set(look.x, 0, look.z);
        camera.position.set(look.x + Math.sin(orbit) * distance, look.reach * 1.7 * zoom, look.z + Math.cos(orbit) * distance);
        camera.lookAt(controls.target);
      }

      banner.set(`${product.toLocaleString("en-US")} instructions, multiplied`);
      banner.sprite.visible = finale > 0.05;
      (banner.sprite.material as THREE.SpriteMaterial).opacity = finale;
      banner.sprite.position.set(0, 2.6 + finale * 0.6, 0);

      ambient.intensity = 1.7 - 0.7 * finale;
      sun.intensity = 1.8 - 0.9 * finale;
      pipeline.bloom.strength = 0.25 + 0.35 * finale;
      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the region in view.
      zoom = Math.max(1, 1.4 / camera.aspect);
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
