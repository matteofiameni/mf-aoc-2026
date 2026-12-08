import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { createPipeline } from "../../engine/render.ts";
import type { Scene } from "../../engine/types.ts";
import { found, lettersOf } from "./color.ts";
import { ordinal } from "./report.ts";
import { blockOf, sizeAfter, type Step } from "./solver.ts";

const HALL = new THREE.Color("#1e2427");
const TRACK = new THREE.Color("#c9a57c");
const FLOW = new THREE.Color("#ffd9a8");
/** Longer side of the floor, in scene units. */
const PLAN = 24;
/** Height of a factor of ten in the towers of part 2. */
const DECADE = 0.9;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

/** A two-line sprite: a caption above, a value below, shrunk to fit. Redrawn only when the text changes. */
function display() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 288;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, toneMapped: false }),
  );
  let shown = "";
  return {
    sprite,
    set(caption: string, value: string) {
      const text = `${caption}\n${value}`;
      if (text === shown) return;
      shown = text;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = "center";
      ctx.fillStyle = "#c9a57c";
      ctx.font = '600 64px "Plex Mono", monospace';
      ctx.fillText(caption, 512, 80, 1000);
      ctx.fillStyle = "#ffd9a8";
      ctx.font = '600 112px "Plex Mono", monospace';
      ctx.fillText(value, 512, 236, 1000);
      texture.needsUpdate = true;
    },
  };
}

const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** A label of the scale of part 2: 10 to the power of `decade`. */
function scaleLabel(decade: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillStyle = decade % 5 === 0 ? "#ffd9a8" : "#c9a57c";
  ctx.font = '600 64px "Plex Mono", monospace';
  ctx.fillText(`10${[...String(decade)].map((digit) => SUPERSCRIPT[Number(digit)]).join("")}`, 248, 52);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false, toneMapped: false }),
  );
  sprite.scale.set(1.6, 0.6, 1);
  return sprite;
}

/**
 * The assembly floor. Part 1 lays the string out as a triangle, one row per step, and each
 * new row is assembled from the tiles it copies. Part 2 raises a tower per letter of the
 * password, one floor per hop at the logarithm of its position, down to the seed.
 */
export const scene: Scene<Step> = (canvas, steps, invalidate) => {
  const tail = Math.ceil(steps.length * 0.25) + 30;
  const seed = steps[0]?.seed ?? "";
  const paints = new Map(lettersOf(seed).map(({ letter, paint }) => [letter, new THREE.Color(paint)]));
  const gold = new THREE.Color(found);
  const towers = steps[0]?.kind === "hop";

  // Part 1: tile of every letter, in order, and the row and column of each.
  const growth = steps.filter((step) => step.kind === "extend");
  const read = steps.find((step) => step.kind === "read");
  const text = seed + growth.map((step) => step.letters).join("");
  const rows = growth.length + 1;
  const widest = Math.max(seed.length, growth.length);
  const pitch = towers ? 1 : PLAN / Math.max(rows, widest, 1);
  const cell = (position: number): [number, number] => {
    if (position < seed.length) return [0, position];
    const block = blockOf(seed.length, position);
    return [block, position - sizeAfter(seed.length, block - 1)];
  };
  const tileAt = (position: number, out: THREE.Vector3) => {
    const [row, col] = cell(position);
    const width = row === 0 ? seed.length : row;
    return out.set((col - (width - 1) / 2) * pitch, 0.3, (row - (rows - 1) / 2) * pitch);
  };

  // Part 2: hops by letter of the password, and the step each hop belongs to.
  const hops = steps.flatMap((step, index) => (step.kind === "hop" ? [{ step, index }] : []));
  const letters = towers ? Math.max(...hops.map(({ step }) => step.index)) + 1 : 0;
  const gap = towers ? Math.min(1.6, PLAN / Math.max(letters, seed.length, 1)) : 1;
  const towerX = (index: number) => (index - (letters - 1) / 2) * gap;
  const seedX = (index: number) => (index - (seed.length - 1) / 2) * gap;
  const heightOf = (position: number) => 0.6 + Math.log10(position + 1) * DECADE;
  const top = towers ? heightOf(Math.max(...hops.map(({ step }) => step.position))) : 0;

  const span = towers ? Math.max(letters * gap, top) + 4 : Math.max(rows, widest) * pitch + 4;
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
  const bench = new THREE.Mesh(
    new THREE.BoxGeometry(span - 2, 0.3, towers ? 6 : span - 2),
    new THREE.MeshStandardMaterial({ color: brand.slate80, roughness: 0.6, metalness: 0.3 }),
  );
  bench.position.set(0, 0.15, towers ? 1.5 : 0);
  bench.receiveShadow = true;
  world.add(ambient, sun, floor, bench);

  // Letter tiles: the string in part 1; the seed and the password letters in part 2.
  const tileCount = towers ? seed.length + letters + hops.length : text.length;
  const tileShape = new THREE.BoxGeometry(1, 1, 1);
  tileShape.translate(0, 0.5, 0);
  const tiles = new THREE.InstancedMesh(
    tileShape,
    new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.2, emissive: "#ffffff", emissiveIntensity: 0.05 }),
    Math.max(1, tileCount),
  );
  tiles.castShadow = true;
  tiles.frustumCulled = false;
  world.add(tiles);

  // Tracks: from copied tiles to their copies in part 1; down the towers in part 2.
  const trackCount = towers ? hops.length + 16 : Math.max(0, ...growth.map((step) => step.n));
  const trackPoints = new Float32Array(Math.max(1, trackCount) * 6);
  const trackColors = new Float32Array(Math.max(1, trackCount) * 6);
  const trackShape = new THREE.BufferGeometry();
  trackShape.setAttribute("position", new THREE.BufferAttribute(trackPoints, 3));
  trackShape.setAttribute("color", new THREE.BufferAttribute(trackColors, 3));
  const tracks = new THREE.LineSegments(
    trackShape,
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, toneMapped: false }),
  );
  tracks.frustumCulled = false;
  world.add(tracks);

  const screen = display();
  world.add(screen.sprite);

  // Part 2: the scale of the towers, one label per factor of ten up to the highest position.
  const decades = towers ? Math.floor((top - 0.6) / DECADE) + 1 : 0;
  for (let decade = 0; decade < decades; decade++) {
    const label = scaleLabel(decade);
    label.position.set(-(letters * gap) / 2 - 1.6, 0.6 + decade * DECADE, -0.8);
    world.add(label);
  }

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, span * 8);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = 1.35;
  controls.target.set(0, towers ? top * 0.4 : 0, 0);
  let turned = false;
  controls.addEventListener("start", () => {
    turned = true;
  });
  controls.addEventListener("change", invalidate);

  const pipeline = createPipeline(canvas, world, camera);

  const matrix = new THREE.Matrix4();
  const still = new THREE.Quaternion();
  const place = new THREE.Vector3();
  const stretch = new THREE.Vector3();
  const tint = new THREE.Color();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const paintOf = (letter: string) => paints.get(letter) ?? TRACK;
  let zoom = 1;
  let tile = 0;
  let segment = 0;

  const putTile = (at: THREE.Vector3, size: number, height: number, color: THREE.Color, glow: number) => {
    stretch.set(size, Math.max(0.001, height), size);
    tiles.setMatrixAt(tile, matrix.compose(at, still, stretch));
    tiles.setColorAt(tile, tint.copy(color).multiplyScalar(glow));
    tile++;
  };
  const putTrack = (a: THREE.Vector3, b: THREE.Vector3, color: THREE.Color) => {
    a.toArray(trackPoints, segment * 6);
    b.toArray(trackPoints, segment * 6 + 3);
    color.toArray(trackColors, segment * 6);
    color.toArray(trackColors, segment * 6 + 3);
    segment++;
  };

  /** Part 1: rows finished before `index`, then the row of step `index` assembled up to `t`. */
  const drawString = (index: number, t: number, finale: number) => {
    const step = steps[index]!;
    const building = step.kind === "extend" ? step : undefined;
    const built = building ? building.size - building.n : text.length;
    const reading = step.kind === "read" ? step : undefined;
    const lift = reading ? smooth(t) : 0;
    const old = TRACK.clone().multiplyScalar(0.35);
    const size = pitch * 0.82;
    for (let position = 0; position < built; position++) {
      tileAt(position, place);
      const inPassword = read !== undefined && position >= read.from && position < read.from + read.password.length;
      const copied = building !== undefined && position >= building.from && position < building.from + building.n;
      let glow = copied ? 1.6 : 1;
      let color = paintOf(text[position]!);
      let height = size * 0.5;
      if (reading) {
        glow = inPassword ? 1 + lift + finale * 0.5 : 1 - 0.55 * lift;
        if (inPassword) {
          height += lift * size * 1.6;
          color = tint.copy(color).lerp(gold, lift).clone();
        }
      }
      putTile(place, size, height, color, glow);
    }
    if (!building) return;
    // Letter k of the new row copies the letter at 2n − 2 − k; each flies in on an arc, one after another.
    for (let k = 0; k < building.n; k++) {
      const source = 2 * building.n - 2 - k;
      const target = built + k;
      tileAt(source, from);
      tileAt(target, to);
      const flight = smooth(clamp(t * 1.6 - (k / Math.max(1, building.n)) * 0.6));
      place.lerpVectors(from, to, flight);
      place.y = 0.3 + Math.sin(flight * Math.PI) * (1 + pitch * 2);
      putTile(place, size, size * 0.5, paintOf(text[target]!), 1 + 0.8 * (1 - flight));
      from.y = to.y = 0.32 + size * 0.5;
      putTrack(from, to, flight < 1 ? FLOW : old);
    }
  };

  /** Part 2: the seed in front, a tower per password letter, hops up to `index` drawn down to `t`. */
  const drawTowers = (index: number, t: number, finale: number) => {
    const size = gap * 0.6;
    const done = new Map<number, string>();
    for (const { step, index: at } of hops) if (at < index || (at === index && t > 0.6)) if (step.letter) done.set(step.index, step.letter);
    const latest = steps[index];
    // The seed, lit where the latest letter landed.
    for (let i = 0; i < seed.length; i++) {
      place.set(seedX(i), 0.3, 4);
      const landed = latest?.kind === "hop" && latest.letter !== undefined && latest.source === i;
      putTile(place, size, size * 0.6, paintOf(seed[i]!), landed ? 1 + smooth(clamp((t - 0.6) / 0.4)) : 1);
    }
    // Password letters at the foot of their towers, grey until traced.
    for (let i = 0; i < letters; i++) {
      place.set(towerX(i), 0.3, 0);
      const letter = done.get(i);
      const color = letter ? tint.copy(paintOf(letter)).lerp(gold, finale).clone() : new THREE.Color(brand.slate60);
      putTile(place, size, size * (letter ? 1 : 0.35), color, letter ? 1 + finale * 0.6 : 0.6);
    }
    // One floor per hop; the current hop slides down to where its copy lies.
    const dim = TRACK.clone().multiplyScalar(0.4);
    for (const { step, index: at } of hops) {
      if (at > index || step.kind !== "hop") continue;
      const current = at === index;
      const fall = current ? smooth(clamp(t / 0.6)) : 1;
      const x = towerX(step.index);
      const high = heightOf(step.position);
      const low = step.letter !== undefined ? 0.3 + size : heightOf(step.source);
      // Once a letter is found, its whole chain takes the paint of the seed letter it copies.
      const found = done.get(step.index);
      place.set(x, high - 0.08, 0);
      putTile(place, size * 1.3, 0.16, found ? paintOf(found) : TRACK, current ? 1.8 : found ? 1.1 : 0.9);
      from.set(x, high, 0);
      to.set(x, high + (low - high) * fall, 0);
      putTrack(from, to, current ? FLOW : found ? paintOf(found) : dim);
      if (current && step.letter !== undefined) {
        // The last hop of a letter: a line from the seed letter it copies.
        from.set(seedX(step.source), 0.3 + size * 0.6, 4);
        to.set(x, 0.3 + size, 0);
        putTrack(from, from.clone().lerp(to, smooth(clamp((t - 0.6) / 0.4))), FLOW);
      }
    }
    // A rule per factor of ten behind the towers, labelled on the left.
    for (let decade = 0; decade < decades; decade++) {
      const y = 0.6 + decade * DECADE;
      const width = (letters * gap) / 2 + 0.6;
      from.set(-width, y, -0.8);
      to.set(width, y, -0.8);
      putTrack(from, to, decade % 5 === 0 ? TRACK.clone().multiplyScalar(0.5) : TRACK.clone().multiplyScalar(0.18));
    }
  };

  return {
    tail,

    frame(cursor) {
      // Step k plays while the cursor runs from k to k + 1, as the report expects; a whole cursor shows the step just finished.
      const index = Math.max(0, Math.min(steps.length - 1, Math.ceil(cursor) - 1));
      const step = steps[index];
      const finale = smooth(clamp((cursor - steps.length) / tail));
      if (!turned) {
        // A small turn, so the towers and the rows of the triangle never stand edge on.
        const [first, turn] = towers ? [0.12, 0.4] : [0.45, 0.5];
        const orbit = first + (cursor / (steps.length + tail)) * turn;
        const distance = span * 1.15 * zoom;
        const height = towers ? top * 0.7 + span * 0.35 : span * 0.85;
        camera.position.set(Math.sin(orbit) * distance, height * zoom, Math.cos(orbit) * distance);
        camera.lookAt(controls.target);
      }
      const size = 1 + finale * 0.4;
      screen.sprite.position.set(0, towers ? top + 2 + finale : 4 + finale, towers ? -2 : -(rows * pitch) / 2 - 2);
      screen.sprite.scale.set(10 * size, 2.8 * size, 1);

      tile = 0;
      segment = 0;
      const t = step && cursor > 0 ? clamp(cursor - index) : 0;
      if (!step || cursor <= 0) {
        if (towers) drawTowers(-1, 0, 0);
        else for (let position = 0; position < seed.length; position++) putTile(tileAt(position, place), pitch * 0.82, pitch * 0.41, paintOf(seed[position]!), 1);
        screen.set(towers ? "Password" : "Seed", towers ? "?" : seed);
      } else if (towers) {
        drawTowers(index, t, finale);
        const passwordSoFar = hops
          .filter(({ step: hop, index: at }) => hop.letter !== undefined && (at < index || (at === index && t > 0.6)))
          .map(({ step: hop }) => hop.letter)
          .join("");
        if (finale > 0) screen.set("Password", passwordSoFar);
        else if (step.kind === "hop") {
          const landed = t > 0.6;
          const value = landed && step.letter !== undefined ? step.letter : ordinal(landed ? step.source : step.position);
          screen.set(`Letter ${step.index + 1} of the password`, value);
        }
      } else {
        drawString(index, t, finale);
        if (step.kind === "extend") screen.set(`Step ${step.n}`, `${step.size.toLocaleString("en-US")} letters`);
        else if (step.kind === "read") screen.set("Password", step.password);
      }

      tiles.count = tile;
      tiles.instanceMatrix.needsUpdate = true;
      if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
      trackShape.setDrawRange(0, segment * 2);
      trackShape.attributes.position!.needsUpdate = true;
      trackShape.attributes.color!.needsUpdate = true;

      ambient.intensity = 1.8 - 0.9 * finale;
      sun.intensity = 2 - 1.2 * finale;
      pipeline.bloom.strength = 0.25 + 0.3 * finale;
      pipeline.render();
    },

    resize(width, height) {
      pipeline.resize(width, height);
      camera.aspect = width / height;
      // Narrow screens need distance to keep the whole floor in view.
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
