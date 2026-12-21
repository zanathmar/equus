import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { animateHorse } from './horse.js';
import { coat } from './coat.js';
import { azimuth, stage } from './world.js';
import { controls } from './controls.js';

function binary(name) {
  const data = document.getElementById(name).textContent.trim();
  const raw = atob(data),
    bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
async function texture(name) {
  const url = URL.createObjectURL(new Blob([binary(name)], { type: 'image/webp' }));
  try {
    return await new T.TextureLoader().loadAsync(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function main() {
  const canvas = document.querySelector('canvas');
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(25, 1, 0.04, 70);
  const [gltf, ...images] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(binary('horse').buffer, ''),
    ...['range', 'earth', 'normal'].map(texture),
  ]);
  const mesh = gltf.scene.getObjectByProperty('isSkinnedMesh', true);
  scene.add(gltf.scene);
  const world = stage(scene, renderer, images);
  let ui;
  const motion = animateHorse(mesh, (leg, gait) => {
    world.step(leg, gait);
    ui?.hoof(leg, gait);
  });
  const paint = coat(mesh);
  let dirty = true;
  canvas.addEventListener('webglcontextrestored', () => {
    dirty = true;
  });
  function resize() {
    dirty = true;
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight);
    const aspect = w / h;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(3456000 / (w * h))));
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    camera.fov =
      (2 * Math.atan(Math.tan((25 * Math.PI) / 360) * Math.max(1, 0.965 / aspect)) * 180) / Math.PI;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();
  ui = controls(canvas, camera, mesh, motion, azimuth);
  const clock = new T.Clock();
  function frame() {
    const dt = Math.min(0.075, clock.getDelta());
    if (!ui.paused) motion.tick(dt * ui.speed);
    const moving = ui.update(dt);
    const recoloring = paint(dt, motion, ui.color);
    if (dirty || !ui.paused || moving || recoloring || ui.capture) {
      world.update(motion);
      renderer.shadowMap.needsUpdate = dirty || !ui.paused;
      renderer.shadowMap.autoUpdate = false;
      renderer.render(scene, camera);
      dirty = false;
    }
    if (ui.capture) {
      ui.capture = false;
      ui.save();
    }
    requestAnimationFrame(frame);
  }
  frame();
  document.body.classList.add('ready');
}
main().catch((e) => {
  console.error(e);
  document.querySelector('#status').textContent =
    'Unable to display the horse. Open this file in a browser with WebGL 2 enabled.';
});
