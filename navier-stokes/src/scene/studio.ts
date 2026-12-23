import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** 两个场景共用的渲染器、柔光与瓷釉材质 */

export function createRenderer(canvas: HTMLCanvasElement) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  r.setClearColor(0x000000, 0);
  r.toneMapping = THREE.NeutralToneMapping;
  r.toneMappingExposure = 1.0;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  return r;
}

export function applyEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.06).texture;
  pm.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.46;
  return env;
}

export function addLights(scene: THREE.Scene, halfWidth: number, halfHeight: number) {
  scene.add(new THREE.HemisphereLight(0xf6faf6, 0x9db3a8, 0.7));
  const key = new THREE.DirectionalLight(0xfff6ea, 2.15);
  key.position.set(-9, 11, -7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const c = key.shadow.camera;
  c.left = -halfWidth;
  c.right = halfWidth;
  c.top = halfHeight;
  c.bottom = -halfHeight;
  c.near = 2;
  c.far = 34;
  key.shadow.radius = 5;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.035;
  key.shadow.intensity = 0.62;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfeaf5, 0.55);
  fill.position.set(8, 9, 10);
  scene.add(fill);
}

export function porcelain(vertexColors = false, color = 0xf1f3ee) {
  return new THREE.MeshPhysicalMaterial({
    color: vertexColors ? 0xffffff : color,
    vertexColors,
    roughness: 0.42,
    metalness: 0,
    clearcoat: 0.7,
    clearcoatRoughness: 0.22,
  });
}

export function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    mats.forEach((x) => {
      (x as THREE.MeshBasicMaterial).map?.dispose();
      x.dispose();
    });
  });
}
