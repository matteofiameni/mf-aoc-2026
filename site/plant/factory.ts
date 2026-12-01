import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { brand } from "../../engine/brand.ts";
import { random } from "../../engine/random.ts";
import { createPipeline } from "../../engine/render.ts";
import { areas, BOARD, positionOf, ROADS } from "./areas.ts";
import { building, smoke, type Animation, type Building } from "./building.ts";
import { add, box, clearPaint, drawn, paint, plain, rod, shade, tube } from "./kit.ts";

const LIGHT = { table: "#1e272c", spot: "#263238", off: "#141c1f" };
const LAMP = "#dfa054";
const RAIL = 49.7;
/** Short of door 24, so the standing train never covers it. */
const PLATFORM = 26;
export const FINALE = 14;

interface Factory {
  resize(width: number, height: number): void;
  frame(seconds: number): void;
  hover(index: number | null): void;
  pick(x: number, y: number): number | null;
  flyTo(index: number, progress: number): void;
  /** Plays the 24-star finale from its start, or jumps to its last frame. */
  finale(elapsed: number): void;
  dispose(): void;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

/** A scale model on a table. `solved` holds the number of solved parts for each area. */
export function createFactory(canvas: HTMLCanvasElement, solved: number[], invalidate: () => void): Factory {
  clearPaint();
  const world = new THREE.Scene();
  const background = new THREE.Color(LIGHT.table);
  world.background = background;

  // Coordinates start at the back corner of the board; the board is centred on the origin.
  const model = new THREE.Group();
  model.position.set(-BOARD.width / 2, 0, -BOARD.depth / 2);
  world.add(model);

  const camera = new THREE.OrthographicCamera();
  const iso = new THREE.Vector3(1, 1, 1).normalize().multiplyScalar(150);
  const aim = new THREE.Vector3(0, 2.6, 0);
  camera.position.copy(aim).add(iso);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(aim);
  controls.enablePan = false;
  controls.minZoom = 1;
  controls.maxZoom = 3;
  controls.minPolarAngle = 0.7;
  controls.maxPolarAngle = 1.15;
  controls.minAzimuthAngle = Math.PI / 4 - 0.6;
  controls.maxAzimuthAngle = Math.PI / 4 + 0.6;
  controls.update();
  controls.addEventListener("change", invalidate);

  const pipeline = createPipeline(canvas, world, camera, THREE.NoToneMapping);
  pipeline.bloom.strength = 0.25;
  pipeline.bloom.threshold = 0.95;

  const next = random(24);
  const animations: Animation[] = [];
  const total = solved.reduce((sum, parts) => sum + parts, 0);
  const complete = total === 24;

  // The table: a pool of studio light around the board.
  const spot = plain(LIGHT.spot);
  const table = add(world, new THREE.CircleGeometry(36, 96), spot, 0, -BOARD.thickness - 0.02, 0);
  table.rotation.x = -Math.PI / 2;

  // The board, with its nameplate on the front edge.
  const { width, depth, thickness } = BOARD;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, depth), [
    plain(brand.slate60),
    plain(brand.slate60),
    plain("#34424a"),
    plain("#34424a"),
    plain("#aeb3b6"),
    plain("#aeb3b6"),
  ]);
  slab.position.set(width / 2, -thickness / 2, depth / 2);
  model.add(slab);
  const plate = drawn(12, thickness, (ctx) => {
    ctx.font = '600 0.62px "Plex Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = brand.slate;
    ctx.fillText("NORTH PLANT, DEC 2026", 6, thickness / 2);
  });
  add(model, new THREE.PlaneGeometry(12, thickness), plate, 20, -thickness / 2, depth + 0.02);

  // Roads turn into the ribbon of the finale.
  const road = plain("#2a353a");
  const roadway = (w: number, d: number, x: number, z: number) => {
    const strip = add(model, new THREE.PlaneGeometry(w, d), road, x, 0.02, z);
    strip.rotation.x = -Math.PI / 2;
  };
  for (const x of ROADS.x) roadway(0.8, depth, x, depth / 2);
  for (const z of ROADS.z) roadway(width, 0.8, width / 2, z);
  for (const x of ROADS.x) {
    for (const z of ROADS.z) {
      tube(model, brand.slate80, 0.07, 3, x + 0.8, 0, z + 0.8);
      add(model, new THREE.SphereGeometry(0.22, 16, 12), plain(brand.ice), x + 0.8, 3.1, z + 0.8);
      add(model, new THREE.SphereGeometry(0.5, 16, 12), plain(brand.ice, 0.18), x + 0.8, 3.1, z + 0.8);
    }
  }

  const buildings: Building[] = [];
  const hulls: THREE.Mesh[] = [];
  const pads: THREE.MeshBasicMaterial[] = [];
  const nextDoor = solved.flatMap((parts, i) => [0, 1].filter((side) => side >= parts).map((side) => i * 2 + side + 1))[0] ?? null;
  areas.forEach((area, i) => {
    const { x, z } = positionOf(i);
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    model.add(g);
    const pad = plain(LAMP, 0.28);
    const ground = add(g, new THREE.PlaneGeometry(10.8, 10.8), pad, 0, 0.01, 0);
    ground.rotation.x = -Math.PI / 2;
    ground.visible = false;
    pads.push(pad);
    pad.userData.mesh = ground;
    buildings.push(building(g, i, area.roof, solved[i] ?? 0, nextDoor, animations));
    const hull = add(g, new THREE.BoxGeometry(8.5, 6, 8.5), new THREE.MeshBasicMaterial({ visible: false }), 0.5, 3, 0.5);
    hull.userData.index = i;
    hulls.push(hull);
  });

  // The tree is made of pipework; each of its 24 lamps stands for one star.
  const tree = new THREE.Group();
  tree.position.set(3, 0, 3);
  tree.scale.setScalar(0.95);
  model.add(tree);
  tube(tree, brand.slate80, 0.15, 8.4, 0, 0, 0);
  const rings = [6, 6, 5, 4, 3].map((lamps, i) => ({ lamps, radius: 2.6 - i * 0.48, y: 0.9 + i * 1.45 }));
  let star = 0;
  for (const [i, { lamps, radius, y }] of rings.entries()) {
    add(tree, shade(new THREE.TorusGeometry(radius, 0.15, 10, 48).rotateX(Math.PI / 2)), paint(brand.green), 0, y, 0);
    add(tree, new THREE.TorusGeometry(radius, 0.05, 8, 48).rotateX(Math.PI / 2), plain(brand.mist), 0, y + 0.15, 0);
    for (let s = 0; s < 4; s++) {
      const angle = (s / 4) * Math.PI * 2 + i * 0.4;
      rod(tree, brand.green, 0.05, new THREE.Vector3(0, y + 0.7, 0), new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    }
    for (let l = 0; l < lamps; l++) {
      // The first two lamps hang at the sides, where nothing stands in front of them.
      const angle = (Math.PI * 3) / 4 + ((l % 2) * lamps + l - (l % 2)) * (Math.PI / lamps);
      const lit = star++ < total;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      add(tree, new THREE.SphereGeometry(0.2, 16, 12), plain(lit ? LAMP : brand.slate60), x, y, z);
      if (lit) add(tree, new THREE.SphereGeometry(0.42, 16, 12), plain(brand.amber, 0.35), x, y, z);
    }
  }
  const crown = plain(complete ? LAMP : brand.slate60);
  add(tree, new THREE.SphereGeometry(0.36, 24, 16), crown, 0, 8.6, 0);
  const halo = plain(brand.amber, 0.4);
  add(tree, new THREE.SphereGeometry(0.8, 24, 16), halo, 0, 8.6, 0).visible = complete;

  // The brand mark, as an illuminated sign at the back of the board.
  const sign = new THREE.Group();
  sign.position.set(27, 0, 1.6);
  model.add(sign);
  const at = (x: number, y: number) => new THREE.Vector3((x - 32) / 9, (48 - y) / 9 + 4.2, 0);
  for (const [a, b] of [[at(8, 48), at(24, 16)], [at(24, 16), at(28.48, 24.96)], [at(35.52, 24.96), at(40, 16)], [at(40, 16), at(56, 48)]] as const) {
    rod(sign, "#ffffff", 0.3, a, b);
  }
  add(sign, new THREE.SphereGeometry(0.6, 24, 16), plain(LAMP), at(32, 32).x, at(32, 32).y, 0);
  for (const x of [-2.6, 2.6]) tube(sign, brand.slate80, 0.12, 4.2, x, 0, 0);

  // Gifts travel along the roads; the line reaches further as stars come in.
  const route = new THREE.CurvePath<THREE.Vector3>();
  const stops = [[0, 14], [38, 14], [38, 26], [RAIL - 1.6, 26]].map(([x, z]) => new THREE.Vector3(x, 0, z));
  for (let i = 0; i < stops.length - 1; i++) route.add(new THREE.LineCurve3(stops[i]!, stops[i + 1]!));
  const reach = total === 0 ? 0 : 0.2 + 0.8 * (total / 24);
  for (let i = 0; i < Math.round(reach * 26); i++) {
    const gift = new THREE.Group();
    model.add(gift);
    const size = 0.6 + next() * 0.2;
    box(gift, ["#c65a45", "#5e7549", brand.slate60][i % 3]!, size, size, size, 0, 0.1, 0);
    box(gift, brand.mist, size + 0.03, size + 0.03, 0.14, 0, 0.1, 0);
    box(gift, brand.mist, 0.14, size + 0.03, size + 0.03, 0, 0.1, 0);
    animations.push((t) => {
      route.getPointAt(((i / Math.round(reach * 26) + (t * 0.9) / route.getLength() / reach) % 1) * reach, gift.position);
    });
  }

  // The railway: the train comes in from the back, stops at Shipping and leaves.
  box(model, "#2a353a", 2.2, thickness, 260, RAIL, -thickness + 0.03, depth / 2);
  for (const x of [-0.4, 0.4]) box(model, brand.slate60, 0.1, 0.1, 260, RAIL + x, 0.06, depth / 2);
  const sleepers = new THREE.InstancedMesh(shade(new THREE.BoxGeometry(1.5, 0.06, 0.3)), paint(brand.slate80), 220);
  for (let i = 0; i < 220; i++) sleepers.setMatrixAt(i, new THREE.Matrix4().setPosition(RAIL, 0.06, depth / 2 - 110 + i));
  model.add(sleepers);
  const train = new THREE.Group();
  model.add(train);
  box(train, brand.red, 1.2, 0.8, 2.6, 0, 0.3, 0);
  box(train, "#c65a45", 1.2, 0.7, 1.1, 0, 1.1, -0.7);
  tube(train, brand.slate, 0.2, 0.6, 0, 1.1, 0.8);
  add(train, new THREE.SphereGeometry(0.16, 16, 12), plain("#ffe0ae"), 0, 0.8, 1.35);
  for (const [i, color] of ["#5e7549", brand.slate60, "#5e7549"].entries()) {
    const z = -3 - i * 3;
    box(train, color, 1.2, 0.7, 2.6, 0, 0.3, z);
    for (const [g, gift] of ["#c65a45", brand.mist, LAMP].entries()) box(train, gift, 0.6, 0.5, 0.6, 0, 1, z - 0.8 + g * 0.8);
  }
  smoke(train, animations, 0, 1.7, 0.8, 0.8);
  const ride = (t: number): number => {
    const clock = t % 34;
    if (clock < 11) return -70 + (70 + PLATFORM) * (1 - (1 - clock / 11) ** 2);
    if (clock < 18) return PLATFORM;
    return PLATFORM + 120 * ((clock - 18) / 12) ** 2;
  };

  // The forest: around the board, and along its two back edges.
  const spots: [number, number, number][] = [];
  while (spots.length < 340) {
    const angle = next() * Math.PI * 2;
    const radius = 24 + next() * 44;
    const x = width / 2 + Math.cos(angle) * radius;
    const z = depth / 2 + Math.sin(angle) * radius;
    const onBoard = x > -2.2 && x < width + 5 && z > -2.2 && z < depth + 5;
    const onRails = Math.abs(x - RAIL) < 3;
    if (!onBoard && !onRails) spots.push([x, z, -thickness]);
  }
  for (let i = 0; i < 11; i++) spots.push([1 + next() * 2, 8 + i * 2.8 + next(), 0]);
  for (let i = 0; i < 14; i++) {
    const x = 7.5 + i * 2.9 + next();
    if (Math.abs(x - 27) > 3.4) spots.push([x, 1 + next() * 2, 0]);
  }
  const layers: [THREE.BufferGeometry, string][] = [
    [new THREE.CylinderGeometry(0.22, 0.22, 0.6, 8).translate(0, 0.3, 0), "#3a322c"],
    [new THREE.ConeGeometry(1.15, 1.6, 10).translate(0, 1.3, 0), "#3f5232"],
    [new THREE.ConeGeometry(0.9, 1.4, 10).translate(0, 2.1, 0), brand.green],
    [new THREE.ConeGeometry(0.62, 1.2, 10).translate(0, 2.9, 0), brand.mist],
  ];
  const sizes = spots.map(() => 0.65 + next() * 0.65);
  for (const [geometry, color] of layers) {
    const mesh = new THREE.InstancedMesh(shade(geometry), paint(color), spots.length);
    spots.forEach(([x, z, y], i) => {
      const s = y === 0 ? sizes[i]! * 0.75 : sizes[i]! * 1.25;
      mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(s, s, s).setPosition(x, y, z));
    });
    mesh.frustumCulled = false;
    model.add(mesh);
  }

  const flakes = 1500;
  const points = new Float32Array(flakes * 3);
  for (let i = 0; i < flakes; i++) points.set([(next() - 0.5) * 120, next() * 46, (next() - 0.5) * 120], i * 3);
  const snowfall = new THREE.BufferGeometry();
  snowfall.setAttribute("position", new THREE.BufferAttribute(points, 3));
  const clock = { value: 0 };
  const flake = new THREE.PointsMaterial({ color: brand.mist, size: 2, transparent: true, opacity: 0.6, depthWrite: false, sizeAttenuation: false });
  flake.onBeforeCompile = (shader) => {
    shader.uniforms.time = clock;
    shader.vertexShader = `uniform float time;\n${shader.vertexShader}`.replace(
      "#include <begin_vertex>",
      `vec3 transformed = position;
      transformed.y = mod(position.y - time * 2.0, 46.0) - 1.0;
      transformed.x += sin(time * 0.5 + position.z) * 1.2;`,
    );
  };
  const snow = new THREE.Points(snowfall, flake);
  snow.frustumCulled = false;
  world.add(snow);

  let size = { width: 1, height: 1 };
  let hovered: number | null = null;
  let departure: number | null = null;
  let timetable = 0;
  let takeoff: { offset: THREE.Vector3; zoom: number } | null = null;
  const raycaster = new THREE.Raycaster();
  const focus = new THREE.Vector3();
  const colors = { table: new THREE.Color(LIGHT.table), spot: new THREE.Color(LIGHT.spot), off: new THREE.Color(LIGHT.off), road: new THREE.Color("#2a353a"), ribbon: new THREE.Color("#c65a45") };

  function look(index: number, amount: number, zoom: number, offset = iso) {
    const { x, z } = positionOf(index);
    focus.set(x - width / 2, 2, z - depth / 2).lerp(aim, 1 - amount);
    camera.position.copy(focus).add(offset);
    camera.lookAt(focus);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }

  return {
    resize(w, h) {
      size = { width: w, height: h };
      pipeline.resize(w, h);
      flake.size = Math.max(1, Math.min(w, h) / 420);
      // Half the area the board and its tree need from this angle.
      const half = Math.max(22.6, 35.8 / (w / h));
      camera.left = (-half * w) / h;
      camera.right = (half * w) / h;
      camera.top = half;
      camera.bottom = -half;
      camera.near = 1;
      camera.far = 400;
      camera.updateProjectionMatrix();
    },

    frame(seconds) {
      clock.value = seconds;
      for (const animate of animations) animate(seconds);
      train.position.set(RAIL, 0, departure ?? ride(seconds - timetable));
      pads.forEach((pad, i) => {
        (pad.userData.mesh as THREE.Mesh).visible = i === hovered;
      });
      pipeline.render();
    },

    hover(index) {
      hovered = index;
    },

    pick(x, y) {
      raycaster.setFromCamera(new THREE.Vector2((x / size.width) * 2 - 1, 1 - (y / size.height) * 2), camera);
      const hit = raycaster.intersectObjects(hulls)[0];
      return hit ? (hit.object.userData.index as number) : null;
    },

    flyTo(index, progress) {
      controls.enabled = false;
      takeoff ??= { offset: camera.position.clone().sub(controls.target), zoom: camera.zoom };
      look(index, ease(progress), takeoff.zoom + (5 - takeoff.zoom) * ease(progress), takeoff.offset);
    },

    finale(elapsed) {
      const last = areas.length - 1;
      // 1: door 24 opens. 2: the studio light goes down. 3: the train leaves. 4: the plant becomes a gift.
      buildings[last]!.slide(1, ease((elapsed - 1) / 1.5));
      const dusk = ease((elapsed - 3) / 2);
      background.copy(colors.table).lerp(colors.off, dusk);
      spot.color.copy(colors.spot).lerp(colors.off, dusk);
      crown.color.set(elapsed > 4.5 ? LAMP : brand.slate60);
      halo.opacity = 0.4 * ease((elapsed - 4.5) / 0.6);
      if (elapsed >= FINALE && departure !== null) timetable = clock.value;
      departure = elapsed < FINALE ? PLATFORM + Math.max(0, (elapsed - 7) / 3.5) ** 2 * 26 : null;
      road.color.copy(colors.road).lerp(colors.ribbon, ease((elapsed - 11) / 2));

      const near = elapsed < 5 ? 1 - ease((elapsed - 3) / 2) : ease((elapsed - 6) / 1.5) * (1 - ease((elapsed - 10) / 2.5));
      const back = 0.22 * ease((elapsed - 10.5) / 3);
      controls.enabled = elapsed >= FINALE;
      controls.minZoom = 0.78;
      look(last, near, 1 + near * 1.1 - back);
      controls.target.copy(focus);
    },

    dispose() {
      controls.dispose();
      pipeline.dispose();
    },
  };
}
