import * as THREE from "three";
import { brand } from "../../engine/brand.ts";
import type { Roof } from "./areas.ts";
import { add, box, drawn, paint, plain, prism, rod, shade, tube } from "./kit.ts";

export type Animation = (time: number) => void;

const HEIGHT = 3.4;
const HALF = 3;
const SNOW = [brand.mist, "#b4b9bb", brand.slate60];
const METAL = "#6a7378";
const DRAWER = { width: 2.8, height: 2.2, shut: 0.3, open: 1.5 };

export interface Building {
  /** Slides a drawer, from shut (0) to open (1). */
  slide(drawer: number, amount: number): void;
}

/** Smoke rising from a point; puffs are drawn as in the model, flat and grey. */
export function smoke(parent: THREE.Object3D, animations: Animation[], x: number, y: number, z: number, scale = 1) {
  const puffs = [0, 1, 2, 3].map((i) => {
    const mesh = add(parent, new THREE.SphereGeometry(0.42 * scale, 16, 12), plain(brand.mist, 0.6));
    return { mesh, material: mesh.material as THREE.MeshBasicMaterial, offset: i / 4 };
  });
  animations.push((time) => {
    for (const { mesh, material, offset } of puffs) {
      const age = (time * 0.18 + offset) % 1;
      mesh.position.set(x + age * 0.5 * scale, y + 0.5 + age * 3.2 * scale, z - age * 0.5 * scale);
      mesh.scale.setScalar(0.8 + age * 1.2);
      material.opacity = 0.6 * (1 - age) * Math.min(1, age * 8);
    }
  });
}

type RoofBuilder = (g: THREE.Group, parts: number, snow: string, speed: number, animations: Animation[]) => void;

const roofs: Record<Roof, RoofBuilder> = {
  containers(g, parts, _snow, speed, animations) {
    box(g, parts ? brand.red : "#7d4a41", 1.2, 0.9, 2.6, 0.7, HEIGHT, -0.9);
    box(g, parts ? "#5e7549" : "#4f5b4a", 1.2, 0.9, 2.6, -0.9, HEIGHT, -0.3);
    const load = box(g, brand.slate60, 1.2, 0.9, 2.6, 0.1, HEIGHT + 0.9, -0.9);
    animations.push((t) => {
      load.position.y = HEIGHT + 1.35 + Math.max(0, Math.sin(t * speed)) * 0.5;
    });
    tube(g, METAL, 0.2, 0.6, 2.3, HEIGHT, -1.7);
    if (parts) smoke(g, animations, 2.3, HEIGHT + 0.6, -1.7, parts / 2);
  },
  stacks(g, parts, _snow, _speed, animations) {
    for (const [i, x] of [-1.7, -0.1, 1.5].entries()) {
      tube(g, METAL, 0.42, 4.2, x, HEIGHT, -1.5);
      tube(g, brand.red, 0.47, 0.35, x, HEIGHT + 3.5, -1.5);
      tube(g, brand.slate, 0.44, 0.1, x, HEIGHT + 4.2, -1.5);
      if (parts === 2 || (parts === 1 && i === 1)) smoke(g, animations, x, HEIGHT + 4.2, -1.5);
    }
  },
  sawtooth(g, parts, snow, _speed, animations) {
    for (let i = 0; i < 3; i++) {
      const x = -3 + i * 2;
      prism(g, snow, parts ? brand.slate80 : "#3a464c", [[0, 0], [2, 0], [2, 1.3]], 6, x, HEIGHT, 0);
      const glass = add(g, new THREE.PlaneGeometry(6, 1.3), plain(parts ? "#dfa054" : brand.slate), x + 2.01, HEIGHT + 0.65, 0);
      glass.rotation.y = Math.PI / 2;
    }
    if (parts) smoke(g, animations, -2, HEIGHT + 1, -2, parts / 2);
  },
  gantry(g, parts, _snow, speed, animations) {
    for (const x of [-2.2, 2.2]) box(g, METAL, 0.4, 2.8, 0.4, x, HEIGHT, 0);
    box(g, METAL, 4.8, 0.4, 0.4, 0, HEIGHT + 2.8, 0);
    const load = new THREE.Group();
    g.add(load);
    box(load, brand.slate, 0.06, 1, 0.06, 0, HEIGHT + 1.9, 0);
    box(load, brand.red, 0.7, 0.7, 0.7, 0, HEIGHT + 1.2, 0);
    animations.push((t) => {
      load.position.x = Math.sin(t * 0.9 * speed) * 1.5;
    });
    tube(g, METAL, 0.24, 0.5, 2.3, HEIGHT, -2.2);
    if (parts) smoke(g, animations, 2.3, HEIGHT + 0.5, -2.2, parts / 2);
  },
  vault(g, parts, snow, _speed, animations) {
    const arc: [number, number][] = Array.from({ length: 25 }, (_, i) => [Math.cos((i / 24) * Math.PI) * 3, Math.sin((i / 24) * Math.PI) * 2.6]);
    prism(g, snow, parts ? brand.slate80 : "#3a464c", arc, 6, 0, HEIGHT, 0, true);
    if (parts) smoke(g, animations, 0, HEIGHT + 2.6, -1.6, parts / 2);
  },
  silos(g, parts, snow, _speed, animations) {
    for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]] as const) {
      tube(g, brand.slate60, 1.15, 2.8, x, HEIGHT, z);
      tube(g, parts === 2 ? "#b4b9bb" : snow, 1.17, 0.12, x, HEIGHT + 2.8, z);
    }
    if (parts) smoke(g, animations, -1.4, HEIGHT + 2.9, -1.4, parts / 2);
  },
  boiler(g, parts, _snow, _speed, animations) {
    const arc: [number, number][] = Array.from({ length: 17 }, (_, i) => [Math.cos((i / 16) * Math.PI) * 0.9, Math.sin((i / 16) * Math.PI) * 1]);
    box(g, METAL, 3.4, 0.25, 2, -0.6, HEIGHT, 1.2);
    prism(g, "#c65a45", brand.red, arc, 3.2, -0.6, HEIGHT + 0.25, 1.2, true);
    tube(g, METAL, 0.7, 2.8, 1.5, HEIGHT, -1.4);
    tube(g, brand.red, 0.75, 0.35, 1.5, HEIGHT + 2.3, -1.4);
    tube(g, brand.slate, 0.72, 0.1, 1.5, HEIGHT + 2.8, -1.4);
    if (parts) smoke(g, animations, 1.5, HEIGHT + 2.9, -1.4, 0.6 + parts / 3);
  },
  loft(g, parts, snow, _speed, animations) {
    box(g, parts ? brand.slate80 : "#3a464c", 3, 1.9, 6, -1.5, HEIGHT, 0);
    const top = add(g, new THREE.PlaneGeometry(3, 6), plain(snow), -1.5, HEIGHT + 1.91, 0);
    top.rotation.x = -Math.PI / 2;
    const strip = add(g, new THREE.PlaneGeometry(5.2, 0.6), plain(parts ? "#dfa054" : brand.slate), 0.01, HEIGHT + 0.95, 0);
    strip.rotation.y = Math.PI / 2;
    box(g, brand.slate60, 1.2, 0.5, 1.2, 1.5, HEIGHT, 1);
    tube(g, METAL, 0.22, 0.5, 1.8, HEIGHT, -1.8);
    if (parts) smoke(g, animations, 1.8, HEIGHT + 0.5, -1.8, parts / 2);
  },
  dome(g, parts, snow, speed, animations) {
    const dome = new THREE.Group();
    dome.position.set(0, HEIGHT, 0);
    g.add(dome);
    const half = new THREE.SphereGeometry(1.7, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    add(dome, shade(half), paint(parts ? "#b4b9bb" : snow));
    const slit = box(dome, brand.slate, 0.4, 1.3, 0.3, 0, 0.3, 1.25);
    slit.rotation.x = -0.5;
    animations.push((t) => {
      dome.rotation.y = t * 0.4 * speed;
    });
    tube(g, brand.mist, 0.06, 3, 2.5, HEIGHT, -2.5);
    add(g, new THREE.SphereGeometry(0.2, 16, 12), plain("#c65a45"), 2.5, HEIGHT + 3, -2.5);
    if (parts) smoke(g, animations, -2.2, HEIGHT, -2.2, parts / 2);
  },
  ribbon(g, parts, _snow, speed, animations) {
    box(g, "#c65a45", 6.04, 0.08, 1, 0, HEIGHT, 0);
    box(g, "#c65a45", 1, 0.08, 6.04, 0, HEIGHT, 0);
    const bow = new THREE.Group();
    bow.position.set(0, HEIGHT + 0.1, 0);
    g.add(bow);
    box(bow, "#c65a45", 0.9, 0.7, 0.9, 0, 0, 0);
    for (const x of [-0.95, 0.95]) add(bow, shade(new THREE.SphereGeometry(0.55, 20, 16)), paint(brand.red), x, 0.5, 0);
    animations.push((t) => {
      bow.scale.setScalar(1 + Math.sin(t * 2 * speed) * 0.05 * Math.ceil(speed));
    });
    if (parts) smoke(g, animations, 2.2, HEIGHT, -2.2, parts / 2);
  },
  fans(g, parts, snow, speed, animations) {
    box(g, parts ? brand.slate80 : "#3a464c", 1.8, 2, 1.8, -2.1, HEIGHT, -2.1);
    const top = add(g, new THREE.PlaneGeometry(1.8, 1.8), plain(snow), -2.1, HEIGHT + 2.01, -2.1);
    top.rotation.x = -Math.PI / 2;
    for (const [x, z] of [[-1, 1], [1.4, -1], [1.6, 1.4]] as const) {
      tube(g, METAL, 0.85, 0.5, x, HEIGHT, z);
      tube(g, brand.slate, 0.8, 0.04, x, HEIGHT + 0.5, z);
      const blade = box(g, brand.mist, 1.3, 0.04, 0.18, x, HEIGHT + 0.56, z);
      animations.push((t) => {
        blade.rotation.y = t * 5 * speed;
      });
    }
    if (parts) smoke(g, animations, -2.1, HEIGHT + 2, -2.1, parts / 2);
  },
  gable(g, parts, snow, speed, animations) {
    prism(g, snow, parts ? brand.slate80 : "#3a464c", [[-3, 0], [3, 0], [0, 2]], 6, 0, HEIGHT, 0, true);
    rod(g, brand.mist, 0.06, new THREE.Vector3(-3, HEIGHT, 3), new THREE.Vector3(-3, HEIGHT + 3, 3));
    const arm = new THREE.Group();
    arm.position.set(-3, HEIGHT + 2.8, 3);
    g.add(arm);
    rod(arm, brand.mist, 0.06, new THREE.Vector3(0, 0, 0), new THREE.Vector3(1.1, 0, 0));
    add(arm, new THREE.SphereGeometry(0.18, 16, 12), plain(parts ? "#dfa054" : "#c65a45"), 1.1, 0, 0);
    animations.push((t) => {
      arm.rotation.z = speed ? Math.max(0, Math.sin(t * 0.6)) * 0.6 : 0;
    });
    if (parts) smoke(g, animations, 1.6, HEIGHT + 1.4, 0, parts / 2);
  },
};

/** `next` is the drawer, if any, that opens next. */
export function building(g: THREE.Group, index: number, roof: Roof, parts: number, next: number | null, animations: Animation[]): Building {
  const snow = SNOW[parts]!;
  const drawers: THREE.Group[] = [];

  box(g, parts ? brand.slate80 : "#3a464c", HALF * 2, HEIGHT, HALF * 2, 0, 0, 0);
  const cap = add(g, new THREE.PlaneGeometry(HALF * 2, HALF * 2), plain(snow), 0, HEIGHT + 0.01, 0);
  cap.rotation.x = -Math.PI / 2;

  // Side 0 faces the viewer's left, side 1 the right. Both are built facing +z.
  for (const side of [0, 1]) {
    const face = new THREE.Group();
    face.rotation.y = (side * Math.PI) / 2;
    g.add(face);
    const lit = side < parts;
    // The corner both sides share is at +x on side 0 and at -x on side 1.
    const mirror = side === 0 ? 1 : -1;
    const at = (fromCorner: number) => mirror * (HALF - fromCorner);

    const glass = plain(lit ? "#dfa054" : side === 0 ? brand.slate : "#222c31");
    for (const u of [0.8, 5.2]) {
      for (const y of [HEIGHT - 1.45, HEIGHT - 2.55]) add(face, new THREE.PlaneGeometry(0.9, 0.7), glass, at(u), y, HALF + 0.02);
    }
    if (lit) {
      for (let i = 0; i < 8; i++) {
        const warm = i % 2 === 0;
        const bulb = plain(warm ? "#dfa054" : brand.ice);
        const base = bulb.color.clone();
        add(face, new THREE.SphereGeometry(0.13, 12, 8), bulb, -HALF + 0.4 + i * 0.74, HEIGHT - 0.16, HALF + 0.05);
        animations.push((t) => {
          bulb.color.copy(base).multiplyScalar(0.9 + Math.sin(t * 2.4 + i * 1.9) * 0.25);
        });
      }
    } else {
      add(face, new THREE.RingGeometry(0.11, 0.18, 24), plain(brand.mist), at(side === 0 ? 0.45 : 5.55), HEIGHT - 0.42, HALF + 0.03);
    }

    const drawer = new THREE.Group();
    const number = index * 2 + side + 1;
    const x = at(1.6 + DRAWER.width / 2);
    const depth = 2.2;
    box(drawer, lit ? "#dfa054" : brand.slate, DRAWER.width, DRAWER.height, depth, 0, 0, -depth / 2);
    const label = drawn(DRAWER.width, DRAWER.height, (ctx) => {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = '600 1.7px "Plex Mono", monospace';
      ctx.fillStyle = lit ? brand.slate : brand.mist;
      ctx.fillText(String(number), DRAWER.width / 2, DRAWER.height / 2 + 0.1);
      if (lit) return;
      ctx.lineWidth = 0.12;
      ctx.strokeStyle = number === next ? "#dfa054" : brand.slate60;
      if (number === next) ctx.setLineDash([0.3, 0.2]);
      ctx.strokeRect(0.06, 0.06, DRAWER.width - 0.12, DRAWER.height - 0.12);
    });
    add(drawer, new THREE.PlaneGeometry(DRAWER.width, DRAWER.height), label, 0, DRAWER.height / 2, 0.02);
    if (!lit) box(drawer, brand.slate80, DRAWER.width, 0.06, depth, 0, DRAWER.height, -depth / 2);
    const gift = box(drawer, side === 0 ? "#c65a45" : "#5e7549", 0.8, 0.6, 0.8, 0, DRAWER.height, -0.75);
    gift.visible = lit;
    drawer.position.set(x, 0, HALF);
    face.add(drawer);
    drawers.push(drawer);

    if (lit) {
      const shape = new THREE.Shape([new THREE.Vector2(-1.4, 0), new THREE.Vector2(1.4, 0), new THREE.Vector2(1.9, 2.8), new THREE.Vector2(-1.9, 2.8)]);
      const pool = add(face, new THREE.ShapeGeometry(shape), plain(brand.amber, 0.3), x, 0.03, HALF);
      pool.rotation.x = Math.PI / 2;
      (pool.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
    }
  }

  roofs[roof](g, parts, snow, [0, 0.5, 1][parts] ?? 1, animations);

  const slide = (drawer: number, amount: number) => {
    drawers[drawer]!.position.z = HALF + DRAWER.shut + (DRAWER.open - DRAWER.shut) * amount;
  };
  drawers.forEach((_, i) => slide(i, i < parts ? 1 : 0));
  return { slide };
}
