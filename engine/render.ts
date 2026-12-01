import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

/** Renderer with bloom, shared by every 3D view. */
export function createPipeline(canvas: HTMLCanvasElement, world: THREE.Scene, camera: THREE.Camera, toneMapping: THREE.ToneMapping = THREE.ACESFilmicToneMapping) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = toneMapping;

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.5, 0.85);
  composer.addPass(new RenderPass(world, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  return {
    bloom,
    render: () => composer.render(),

    resize(width: number, height: number) {
      const ratio = Math.min(devicePixelRatio, 1.5);
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
    },

    dispose() {
      world.traverse((node) => {
        if (node instanceof THREE.InstancedMesh) node.dispose();
        if (!("geometry" in node && "material" in node)) return;
        (node.geometry as THREE.BufferGeometry).dispose();
        for (const material of [node.material].flat() as (THREE.Material & { map?: THREE.Texture | null })[]) {
          material.map?.dispose();
          material.dispose();
        }
      });
      bloom.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
