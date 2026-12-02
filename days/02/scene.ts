import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { palette } from "./color.ts";
import { COLORS, type Step } from "./solver.ts";

const SMOKE = new THREE.Color("#2a2522");
/** Waypoints on the ring: six full rounds of colors. */
const PADS = COLORS.length * 6;
const RADIUS = 10;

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

/** A foundry floor: the waypoints are a ring of crucibles, hotter the more often the robot stops on them. */
export const scene: Scene<Step> = (canvas, steps, invalidate) => {
  // walked[i] is the distance covered before step i; the robot stands on walked[i] % PADS.
  const walked = [0];
  for (const step of steps) walked.push(walked.at(-1)! + step.distance);
  const visits = new Array<number>(PADS).fill(0);
  for (let i = 1; i < walked.length; i++) visits[walked[i]! % PADS]!++;
  const hottest = Math.max(1, ...visits);
  // Crucibles of any height fit the scene.
  const unit = Math.min(0.35, 6 / hottest);
  const tail = Math.ceil(steps.length * 0.25) + 20;
  const span = RADIUS * 2 + 4;

  const world = new THREE.Scene();
  world.background = SMOKE;
  const fog = new THREE.Fog(SMOKE, span * 1.4, span * 3.2);
  world.fog = fog;
  const ambient = new THREE.HemisphereLight("#e8d2bd", "#3a302a", 1.8);
  const sun = new THREE.DirectionalLight("#ffe2c0", 2);
  sun.position.set(span * 0.5, span, span * 0.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.1, far: span * 4 });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(span * 10, span * 10),
    new THREE.MeshStandardMaterial({ color: brand.slate, roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const track = new THREE.Mesh(
    new THREE.RingGeometry(RADIUS - 1.2, RADIUS + 1.2, 128),
    new THREE.MeshStandardMaterial({ color: brand.slate80, roughness: 0.8 }),
  );
  track.rotation.x = -Math.PI / 2;
  track.position.y = 0.01;
  track.receiveShadow = true;
  world.add(ambient, sun, floor, track);

  const shape = new THREE.CylinderGeometry(0.62, 0.78, 1, 24);
  shape.translate(0, 0.5, 0);
  const crucibles = new THREE.InstancedMesh(
    shape,
    new THREE.MeshStandardMaterial({ roughness: 0.45, emissive: "#ffffff", emissiveIntensity: 0.03 }),
    PADS,
  );
  crucibles.castShadow = true;
  crucibles.receiveShadow = true;
  crucibles.frustumCulled = false;
  world.add(crucibles);
  const paints = palette.map(({ paint }) => new THREE.Color(paint));
  const angleOf = (pad: number) => (pad / PADS) * Math.PI * 2;

  const robot = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.55, 0.9),
    new THREE.MeshStandardMaterial({ color: brand.mist, roughness: 0.4, metalness: 0.3 }),
  );
  body.position.y = 0.28;
  body.castShadow = true;
  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 24, 16),
    new THREE.MeshStandardMaterial({ color: "#000000", emissiveIntensity: 2.4 }),
  );
  eye.position.y = 0.75;
  const glow = new THREE.PointLight("#ffffff", 0, 7, 1.6);
  glow.position.y = 1.4;
  robot.add(body, eye, glow);
  world.add(robot);

  const total = counter();
  total.sprite.position.set(0, 2.2, 0);
  world.add(total.sprite);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, span * 8);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.35;
  controls.target.set(0, 1, 0);
  let turned = false;
  controls.addEventListener("start", () => {
    turned = true;
  });
  controls.addEventListener("change", invalidate);

  const pipeline = createPipeline(canvas, world, camera);

  const matrix = new THREE.Matrix4();
  const tint = new THREE.Color();
  const counts = new Array<number>(PADS);
  let zoom = 1;

  return {
    tail,

    frame(cursor) {
      const done = Math.min(Math.floor(cursor), steps.length);
      const moving = steps[done];
      const t = moving ? smooth(cursor - done) : 0;
      const finale = smooth(clamp((cursor - steps.length) / tail));

      counts.fill(0);
      for (let i = 1; i <= done; i++) counts[walked[i]! % PADS]!++;
      const here = walked[done]! % PADS;

      for (let pad = 0; pad < PADS; pad++) {
        const heat = counts[pad]! / hottest;
        const angle = angleOf(pad);
        matrix
          .makeScale(1, 0.3 + counts[pad]! * unit, 1)
          .setPosition(Math.sin(angle) * RADIUS, 0, Math.cos(angle) * RADIUS);
        crucibles.setMatrixAt(pad, matrix);
        tint.copy(paints[pad % COLORS.length]!).lerp(SMOKE, 0.55 * (1 - heat));
        tint.multiplyScalar(1 + heat * (0.6 + 0.8 * finale) + (pad === here && !finale ? 0.8 : 0));
        crucibles.setColorAt(pad, tint);
      }
      crucibles.instanceMatrix.needsUpdate = true;
      if (crucibles.instanceColor) crucibles.instanceColor.needsUpdate = true;

      // The robot walks along the ring, hopping once per instruction.
      const position = walked[done]! + (moving ? moving.distance * t : 0);
      const angle = angleOf(position);
      const from = walked[done]! % PADS;
      const to = moving ? walked[done + 1]! % PADS : from;
      const ground = 0.3 + (moving ? (counts[from]! * (1 - t) + (counts[to]! + 1) * t) : counts[from]!) * unit;
      const hop = moving ? Math.sin(Math.PI * t) * (0.5 + 0.25 * moving.distance) : 0;
      robot.position.set(Math.sin(angle) * RADIUS, ground + hop, Math.cos(angle) * RADIUS);
      robot.rotation.y = angle + Math.PI / 2;
      const target = paints[moving ? moving.to : (steps[done - 1]?.to ?? 0)]!;
      (eye.material as THREE.MeshStandardMaterial).emissive.copy(target);
      glow.color.copy(target);
      glow.intensity = 14 * (1 - finale);

      total.set(String(Math.round(position)));
      const size = 1 + finale * 1.2;
      total.sprite.scale.set(6.4 * size, 2 * size, 1);
      total.sprite.position.y = 2.2 + finale * 2;

      ambient.intensity = 1.8 - 0.9 * finale;
      sun.intensity = 2 - 1.2 * finale;
      pipeline.bloom.strength = 0.25 + 0.25 * finale;

      if (!turned) {
        const orbit = 0.4 + (cursor / (steps.length + tail)) * 1.4;
        const radius = span * (1.15 + 0.05 * finale) * zoom;
        camera.position.set(Math.sin(orbit) * radius, span * (0.6 + 0.15 * finale) * zoom, Math.cos(orbit) * radius);
        camera.lookAt(controls.target);
      }
      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the whole ring in view.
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
