import * as THREE from "three";

/** Flat, unlit materials: light is baked per face, so colors stay exactly as drawn. */
const cache = new Map<string, THREE.MeshBasicMaterial>();

export function paint(color: string): THREE.MeshBasicMaterial {
  let material = cache.get(color);
  if (!material) cache.set(color, (material = new THREE.MeshBasicMaterial({ color, vertexColors: true })));
  return material;
}

/** Materials belong to one view; the next view builds its own. */
export function clearPaint() {
  cache.clear();
}

/** Top faces brighter, right faces darker. */
export function shade<T extends THREE.BufferGeometry>(geometry: T): T {
  const normals = geometry.getAttribute("normal");
  const colors = new Float32Array(normals.count * 3);
  for (let i = 0; i < normals.count; i++) {
    const x = normals.getX(i);
    const y = normals.getY(i);
    const z = normals.getZ(i);
    const light = y * y * (y > 0 ? 1.04 : 0.7) + z * z * (z > 0 ? 1 : 0.75) + x * x * (x > 0 ? 0.8 : 0.85);
    colors.fill(light ** 2.2, i * 3, i * 3 + 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** A box standing on y. */
export function box(parent: THREE.Object3D, color: string, w: number, h: number, d: number, x: number, y: number, z: number) {
  return add(parent, shade(new THREE.BoxGeometry(w, h, d)), paint(color), x, y + h / 2, z);
}

/** A cylinder standing on y. */
export function tube(parent: THREE.Object3D, color: string, r: number, h: number, x: number, y: number, z: number, top = r) {
  return add(parent, shade(new THREE.CylinderGeometry(top, r, h, 28)), paint(color), x, y + h / 2, z);
}

/** A rod between two points. */
export function rod(parent: THREE.Object3D, color: string, r: number, from: THREE.Vector3, to: THREE.Vector3) {
  const geometry = new THREE.CylinderGeometry(r, r, from.distanceTo(to), 12);
  const direction = to.clone().sub(from).normalize();
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction));
  const middle = from.clone().lerp(to, 0.5);
  return add(parent, shade(geometry), paint(color), middle.x, middle.y, middle.z);
}

/** A prism: a profile extruded along z (or along x when turned), centred, with its own end color. */
export function prism(parent: THREE.Object3D, color: string, end: string, profile: [number, number][], depth: number, x: number, y: number, z: number, turned = false) {
  const shape = new THREE.Shape(profile.map(([px, py]) => new THREE.Vector2(px, py)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
  if (turned) geometry.rotateY(Math.PI / 2);
  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>(shade(geometry), [paint(end), paint(color)]);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export function plain(color: string, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
}

/** A texture drawn at 100 px per unit. */
export function drawn(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.MeshBasicMaterial {
  const canvas = document.createElement("canvas");
  canvas.width = width * 100;
  canvas.height = height * 100;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(100, 100);
  draw(ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map, transparent: true });
}
