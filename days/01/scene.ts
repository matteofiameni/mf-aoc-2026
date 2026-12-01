import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { colorOf } from "./color.ts";
import type { Step } from "./solver.ts";

const NIGHT = new THREE.Color("#2c3a41");
const PITCH = 1.5;
const DROP = 26;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

function label(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.font = '600 84px "Plex Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillStyle = "#f7f8f8";
  ctx.fillText(text, 128, 96);
  const material = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    depthTest: false,
    toneMapped: false,
  });
  return new THREE.Sprite(material);
}

/** A container yard by night: every ID owns a plot, and the chosen stacks become beacons. */
export const scene: Scene<Step> = (canvas, steps, invalidate) => {
  const stored = steps.flatMap((step) => (step.type === "store" ? [step.id] : []));
  const selected = steps.flatMap((step) => (step.type === "select" ? step.ids : []));
  const ids = [...new Set(stored)].sort((a, b) => a - b);
  const side = Math.ceil(Math.sqrt(ids.length));
  const plots = new Map(
    ids.map((id, i) => [
      id,
      { x: ((i % side) - (side - 1) / 2) * PITCH, z: (Math.floor(i / side) - (side - 1) / 2) * PITCH },
    ]),
  );
  const heights = new Map<number, number>();
  const boxes = stored.map((id, i) => {
    const level = heights.get(id) ?? 0;
    heights.set(id, level + 1);
    return { id, level, order: i, chosen: selected.includes(id), paint: new THREE.Color(colorOf(id)) };
  });
  const tallest = Math.max(1, ...heights.values());
  // Stacks of any height fit the yard.
  const unit = Math.min(0.9, (side * PITCH * 0.5) / tallest);
  const fall = Math.max(6, steps.length * 0.07);
  const tail = Math.ceil(steps.length * 0.35);
  const span = side * PITCH;

  const world = new THREE.Scene();
  world.background = NIGHT;
  const fog = new THREE.Fog(NIGHT, span * 1.5, span * 3.6);
  world.fog = fog;
  const ambient = new THREE.HemisphereLight("#c4d3da", "#3c484e", 2.2);
  const moon = new THREE.DirectionalLight("#ffe6bd", 2.6);
  moon.position.set(span * 0.6, span, span * 0.35);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.1, far: span * 4 });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(span * 10, span * 10),
    new THREE.MeshStandardMaterial({ color: brand.slate, roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const grid = new THREE.GridHelper(side * PITCH, side, brand.slate80, "#3a464c");
  grid.position.y = 0.01;
  world.add(ambient, moon, floor, grid);

  const crates = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.1, unit * 0.94, 1.1),
    new THREE.MeshStandardMaterial({ roughness: 0.55, emissive: "#ffffff", emissiveIntensity: 0.02 }),
    Math.max(1, boxes.length),
  );
  crates.castShadow = true;
  crates.receiveShadow = true;
  crates.frustumCulled = false;
  world.add(crates);

  const beacons = selected.map((id) => {
    const { x, z } = plots.get(id)!;
    // Very dark IDs still need a visible beacon.
    const glow = new THREE.Color(colorOf(id)).lerp(new THREE.Color(brand.ice), 0.25);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.5, span * 1.6, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: glow,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    beam.position.set(x, span * 0.8, z);
    const light = new THREE.PointLight(glow, 0, span * 0.6, 1.4);
    const top = heights.get(id)! * unit;
    light.position.set(x, top + 2, z);
    const tag = label(`${id}`);
    tag.position.set(x, top + span * 0.09, z);
    tag.scale.set(span * 0.16, span * 0.08, 1);
    world.add(beam, light, tag);
    return { beam, light, tag };
  });

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, span * 8);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.5;
  controls.maxPolarAngle = 1.4;
  controls.target.set(0, tallest * unit * 0.25, 0);
  let turned = false;
  controls.addEventListener("start", () => {
    turned = true;
  });
  controls.addEventListener("change", invalidate);

  const pipeline = createPipeline(canvas, world, camera);

  const matrix = new THREE.Matrix4();
  const tint = new THREE.Color();
  let zoom = 1;

  return {
    tail,

    frame(cursor) {
      const finale = smooth(clamp((cursor - steps.length - fall) / Math.max(1, tail - fall)));

      boxes.forEach((box, i) => {
        const progress = clamp((cursor - box.order) / fall);
        const { x, z } = plots.get(box.id)!;
        const lift = (1 - progress ** 2) * DROP;
        const visible = cursor > box.order ? 1 : 0;
        // Everything that was not chosen sinks almost to the ground.
        const squash = box.chosen ? 1 : 1 - 0.82 * finale;
        const y = (box.level + 0.5) * unit * squash + lift;
        matrix.makeScale(visible, visible * squash, visible).setPosition(x, y, z);
        crates.setMatrixAt(i, matrix);
        tint.copy(box.paint);
        if (box.chosen) tint.multiplyScalar(1 + finale);
        else tint.lerp(NIGHT, finale * 0.7);
        crates.setColorAt(i, tint);
      });
      crates.instanceMatrix.needsUpdate = true;
      if (crates.instanceColor) crates.instanceColor.needsUpdate = true;

      ambient.intensity = 2.2 - 1.4 * finale;
      moon.intensity = 2.6 - 1.7 * finale;
      pipeline.bloom.strength = 0.2 + 0.12 * finale;
      for (const { beam, light, tag } of beacons) {
        beam.material.opacity = 0.16 * finale;
        light.intensity = span * 1.1 * finale;
        tag.material.opacity = finale;
      }

      if (!turned) {
        const angle = 0.6 + (cursor / (steps.length + tail)) * 1.5;
        const radius = span * (1.45 + 0.1 * finale) * zoom;
        camera.position.set(Math.sin(angle) * radius, span * (0.75 - 0.1 * finale) * zoom, Math.cos(angle) * radius);
        camera.lookAt(controls.target);
      }
      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the whole yard in view.
      zoom = Math.max(1, 1.45 / camera.aspect);
      fog.near = span * 1.5 * zoom;
      fog.far = span * 3.6 * zoom;
      camera.updateProjectionMatrix();
    },

    dispose() {
      controls.dispose();
      pipeline.dispose();
    },
  };
};
