import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { fit, miss, waves } from "./color.ts";
import { middleOf } from "./report.ts";
import { ANCHORS, TARGET, apply, type Step } from "./solver.ts";

const HALL = new THREE.Color("#1d2326");
/** Distance between two silos wired together. */
const CELL = 0.55;
const RADIUS = 0.17;
const SILO = 1.1;
/** The flat roof is split in four wedges, one per corner, each facing its corner. */
const ROOF = 0.1;
const PIPE = 0.32;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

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
      ctx.fillText(text, canvas.width / 2, size * 1.05);
      texture.needsUpdate = true;
    },
  };
}

/** Grid place of every light, from the waves of corner A and of B, the next corner along a side, as part 2 does. */
function layout(steps: Step[]) {
  const first = steps[0];
  if (first?.type !== "reach") throw new Error("no waves to place the lights from");
  const { side, corners } = first;
  const distances = corners.map(() => new Map<number, number>());
  for (const step of steps) {
    if (step.type !== "reach") continue;
    for (const light of step.lights) distances[step.corner]!.set(light, step.distance);
  }
  const fromA = distances[0]!;
  const fromB = distances[corners.findIndex((corner) => fromA.get(corner) === side - 1)]!;
  const place = new Map<number, [number, number]>();
  for (const [light, a] of fromA) {
    const column = (a - fromB.get(light)! + side - 1) / 2;
    place.set(light, [a - column, column]);
  }
  // Wedge k of every roof faces corner k.
  const facing = corners.map((corner) => {
    const [row, column] = place.get(corner)!;
    return Math.atan2(row - (side - 1) / 2, column - (side - 1) / 2);
  });
  return { side, place, facing };
}

type Pose = { angle: number; mirror: number; x: number; z: number };

/**
 * The silo farm: one silo per light, one pipe per wire. Each wave paints a wedge of its color
 * on the silos of its front; in part 2 the farm then turns and flips over three anchor posts.
 */
export const scene: Scene<Step> = (canvas, steps, invalidate) => {
  const { side, place, facing } = layout(steps);
  const half = (side - 1) / 2;
  const lights = [...place.keys()];
  const local = (light: number, out: THREE.Vector3) => {
    const [row, column] = place.get(light)!;
    return out.set((row - half) * CELL, 0, (column - half) * CELL);
  };
  const orients = steps.flatMap((step) => (step.type === "orient" ? [step] : []));
  const orientAt = steps.flatMap((step, i) => (step.type === "orient" ? [i] : []));
  const part = orients.length > 0 ? 1 : 0;
  const answer = part === 0 ? middleOf(steps) : TARGET;
  const tail = Math.ceil(steps.length * 0.3) + 30;
  const span = side * CELL + 4;
  const reach = part === 0 ? 1 : 1.35;

  // Puzzle coordinates of the farm's middle in the pose that fits; the world is centred on it.
  const final = orients.at(-1);
  const [cx, cy] = final ? apply(final.symmetry, [half, half]) : [0, 0];
  const centre = final ? [cx + final.offset[0], cy + final.offset[1]] : [0, 0];
  const rest: Pose = { angle: 0, mirror: 1, x: 0, z: 0 };
  const poseOf = (step: (typeof orients)[number]): Pose => {
    const [x, y] = apply(step.symmetry, [half, half]);
    return {
      angle: (-(step.symmetry % 4) * Math.PI) / 2,
      mirror: step.symmetry >= 4 ? -1 : 1,
      x: (x + step.offset[0] - centre[0]!) * CELL,
      z: (y + step.offset[1] - centre[1]!) * CELL,
    };
  };

  const world = new THREE.Scene();
  world.background = HALL;
  const fog = new THREE.Fog(HALL, span * 1.6, span * 3.8);
  world.fog = fog;
  const ambient = new THREE.HemisphereLight("#e2e8ea", "#2a3034", 1.7);
  const sun = new THREE.DirectionalLight("#fff3e0", 2);
  sun.position.set(span * 0.4, span, span * 0.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const reachOfShadow = span * reach;
  Object.assign(sun.shadow.camera, {
    left: -reachOfShadow, right: reachOfShadow, top: reachOfShadow, bottom: -reachOfShadow, near: 0.1, far: span * 4,
  });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(span * 12, span * 12),
    new THREE.MeshStandardMaterial({ color: brand.slate, roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  world.add(ambient, sun, floor);

  // Everything that turns with the farm.
  const farm = new THREE.Group();
  world.add(farm);
  const matrix = new THREE.Matrix4();
  const still = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const other = new THREE.Vector3();
  const stretch = new THREE.Vector3();

  const shellShape = new THREE.CylinderGeometry(RADIUS, RADIUS, SILO, 14);
  shellShape.translate(0, SILO / 2, 0);
  const roofShape = new THREE.CylinderGeometry(RADIUS * 1.36, RADIUS * 1.36, ROOF * 0.5, 16);
  roofShape.translate(0, SILO + ROOF * 0.25, 0);
  const shells = new THREE.InstancedMesh(shellShape, new THREE.MeshStandardMaterial({ color: "#7c878c", roughness: 0.45, metalness: 0.5 }), lights.length);
  const roofs = new THREE.InstancedMesh(roofShape, new THREE.MeshStandardMaterial({ color: "#9aa3a7", roughness: 0.4, metalness: 0.6 }), lights.length);
  lights.forEach((light, i) => {
    matrix.setPosition(local(light, at));
    shells.setMatrixAt(i, matrix);
    roofs.setMatrixAt(i, matrix);
  });
  shells.castShadow = roofs.castShadow = true;
  shells.receiveShadow = true;

  // Neighbours on the grid are always wired: one pipe to the next row and one to the next column.
  const pipes = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: "#5e676b", roughness: 0.5, metalness: 0.5 }),
    2 * side * (side - 1),
  );
  let pipe = 0;
  const length = CELL - 2 * RADIUS;
  for (let row = 0; row < side; row++) {
    for (let column = 0; column < side; column++) {
      at.set((row - half) * CELL, PIPE, (column - half) * CELL);
      if (row < side - 1) {
        other.set(at.x + CELL / 2, PIPE, at.z);
        pipes.setMatrixAt(pipe++, matrix.compose(other, still, stretch.set(length, 0.05, 0.05)));
      }
      if (column < side - 1) {
        other.set(at.x, PIPE, at.z + CELL / 2);
        pipes.setMatrixAt(pipe++, matrix.compose(other, still, stretch.set(0.05, 0.05, length)));
      }
    }
  }
  farm.add(shells, roofs, pipes);

  // One wedge mesh per corner; instance i of corner k is the i-th light its wave reaches.
  const wedgeShapes = facing.map((angle) => {
    const shape = new THREE.CylinderGeometry(RADIUS * 1.42, RADIUS * 1.42, ROOF, 6, 1, false, angle - Math.PI / 4, Math.PI / 2);
    shape.translate(0, ROOF / 2, 0);
    return shape;
  });
  const orders = waves.map(() => [] as number[]);
  /** For each step, the wedge instances it paints: from `start`, `lights.length` of them. */
  const starts = steps.map((step) => {
    if (step.type !== "reach") return 0;
    const start = orders[step.corner]!.length;
    orders[step.corner]!.push(...step.lights);
    return start;
  });
  const paints = waves.map((paint) => new THREE.Color(paint));
  const wedges = waves.map((paint, corner) => {
    const mesh = new THREE.InstancedMesh(
      wedgeShapes[corner] ?? wedgeShapes[0]!,
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.5, emissive: paint, emissiveIntensity: 0.15 }),
      Math.max(1, orders[corner]!.length),
    );
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    farm.add(mesh);
    return mesh;
  });
  const tint = new THREE.Color();
  const writeWedge = (corner: number, index: number, height: number, glow: number) => {
    local(orders[corner]![index]!, at).y = SILO;
    stretch.set(1, Math.max(0.001, height), 1);
    wedges[corner]!.setMatrixAt(index, matrix.compose(at, still, stretch));
    wedges[corner]!.setColorAt(index, tint.copy(paints[corner]!).multiplyScalar(glow));
  };
  // Every wedge is written once at full height; the front being painted is rewritten each frame.
  for (let corner = 0; corner < waves.length; corner++) {
    for (let i = 0; i < orders[corner]!.length; i++) writeWedge(corner, i, 1, 1);
  }
  let painting: { corner: number; start: number; count: number } | null = null;

  // A cap on the silos of lights 1, 2 and 3, and a beacon on the answer.
  const capShape = new THREE.CylinderGeometry(RADIUS * 1.25, RADIUS * 1.25, 0.08, 16);
  const caps = ANCHORS.map(({ light }) => {
    const cap = new THREE.Mesh(capShape, new THREE.MeshStandardMaterial({ color: "#000000", emissive: brand.amber, emissiveIntensity: 2 }));
    if (place.has(light)) local(light, cap.position).y = SILO + ROOF + 0.08;
    cap.visible = part === 1 && place.has(light);
    farm.add(cap);
    return cap;
  });
  const beaconShape = new THREE.CylinderGeometry(0.07, 0.07, 1, 12);
  beaconShape.translate(0, 0.5, 0);
  const beacon = new THREE.Mesh(beaconShape, new THREE.MeshStandardMaterial({ color: "#000000", emissive: "#ffd9a8", emissiveIntensity: 3 }));
  if (answer !== undefined && place.has(answer)) local(answer, beacon.position).y = SILO + ROOF;
  farm.add(beacon);

  // Anchor posts stay on the ground while the farm turns.
  const postShape = new THREE.CylinderGeometry(0.06, 0.06, 2.4, 12);
  postShape.translate(0, 1.2, 0);
  const posts = ANCHORS.map(({ x, y }, i) => {
    const material = new THREE.MeshStandardMaterial({ color: "#000000", emissive: brand.amber, emissiveIntensity: 1.5 });
    const post = new THREE.Mesh(postShape, material);
    post.position.set((x - centre[0]!) * CELL, 0, (y - centre[1]!) * CELL);
    const tag = label(160, 96, "#ffd9a8");
    tag.set(String(ANCHORS[i]!.light));
    tag.sprite.scale.set(0.9, 0.75, 1);
    tag.sprite.position.set(post.position.x, 2.9, post.position.z);
    post.visible = tag.sprite.visible = part === 1;
    world.add(post, tag.sprite);
    return { post, material };
  });

  const banner = label(1600, 120, "#ffd9a8");
  banner.sprite.scale.set(12, 1.26, 1);
  world.add(banner.sprite);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, span * 10);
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
  const fitColor = new THREE.Color(fit);
  const missColor = new THREE.Color(miss);
  const waiting = new THREE.Color(brand.amber);
  let zoom = 1;

  const pose = (from: Pose, to: Pose, t: number) => {
    farm.rotation.y = lerp(from.angle, to.angle, t);
    farm.scale.set(1, 1, lerp(from.mirror, to.mirror, t));
    farm.position.set(lerp(from.x, to.x, t), 0, lerp(from.z, to.z, t));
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
        const orbit = 0.6 + (cursor / (steps.length + tail)) * 1.1;
        const distance = span * 1.1 * zoom * reach;
        camera.position.set(Math.sin(orbit) * distance, span * 0.8 * zoom * reach, Math.cos(orbit) * distance);
        camera.lookAt(controls.target);
      }

      // Wedges: every front before this step at full height, this step's front rising and lit until the next one.
      const counts = waves.map(() => 0);
      for (let i = 0; i < (started ? index + 1 : 0); i++) {
        const step = steps[i]!;
        if (step.type === "reach") counts[step.corner] = starts[i]! + step.lights.length;
      }
      if (painting) {
        for (let i = 0; i < painting.count; i++) writeWedge(painting.corner, painting.start + i, 1, 1);
        wedges[painting.corner]!.instanceMatrix.needsUpdate = true;
        if (wedges[painting.corner]!.instanceColor) wedges[painting.corner]!.instanceColor!.needsUpdate = true;
        painting = null;
      }
      const step = steps[index];
      if (started && step?.type === "reach") {
        const rise = smooth(clamp(t / 0.7));
        painting = { corner: step.corner, start: starts[index]!, count: step.lights.length };
        for (let i = 0; i < painting.count; i++) writeWedge(step.corner, painting.start + i, rise, 1.8 + 2.5 * (1 - rise));
      }
      wedges.forEach((mesh, corner) => {
        mesh.count = counts[corner]!;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });

      // Orientations: the farm moves from the last pose tried to this one, then the posts report.
      const tried = started ? orients.filter((_, k) => orientAt[k]! <= index) : [];
      const current = tried.at(-1);
      if (!current) {
        pose(rest, rest, 0);
      } else {
        const previous = tried.at(-2);
        const move = step === current ? smooth(clamp(t / 0.7)) : 1;
        pose(previous ? poseOf(previous) : rest, poseOf(current), move);
      }
      posts.forEach(({ material }, i) => {
        const settled = current && (step !== current || t >= 0.7);
        material.emissive.copy(!settled ? waiting : current.fits[i] ? fitColor : missColor);
      });
      for (const cap of caps) (cap.material as THREE.MeshStandardMaterial).emissiveIntensity = 2 + finale;

      // Finale: a beacon rises on the answer and the banner names it.
      beacon.visible = finale > 0 && answer !== undefined;
      beacon.scale.set(1, 0.01 + 4 * finale, 1);
      farm.updateMatrixWorld();
      at.copy(beacon.position);
      farm.localToWorld(at);
      banner.set(part === 0 ? `Light ${answer}` : `Light ${TARGET}: ${final?.target.join(",") ?? ""}`);
      banner.sprite.visible = finale > 0.05;
      (banner.sprite.material as THREE.SpriteMaterial).opacity = finale;
      banner.sprite.position.set(at.x, 5.6 + finale * 0.4, at.z);

      ambient.intensity = 1.7 - 0.8 * finale;
      sun.intensity = 2 - 1.1 * finale;
      pipeline.bloom.strength = 0.25 + 0.3 * finale;
      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the whole farm in view.
      zoom = Math.max(1, 1.4 / camera.aspect);
      fog.near = span * 1.6 * zoom * reach;
      fog.far = span * 3.8 * zoom * reach;
      camera.updateProjectionMatrix();
    },

    dispose() {
      controls.dispose();
      pipeline.dispose();
    },
  };
};
