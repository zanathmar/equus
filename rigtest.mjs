import { animateHorse } from './src/horse.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as T from 'three';
const data = fs.readFileSync('src/assets/horse.glb');
const n = data.readUInt32LE(12),
  doc = JSON.parse(data.subarray(20, n + 20));
delete doc.images;
delete doc.textures;
delete doc.samplers;
doc.materials = [{}];
data.fill(32, 20, 20 + n);
data.write(JSON.stringify(doc), 20);
globalThis.self = globalThis;
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer, '');
const mesh = gltf.scene.getObjectByProperty('isSkinnedMesh', true);
const legs = [[], [], [], []],
  v = new T.Vector3();
for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
  mesh.getVertexPosition(i, v);
  if (v.y < 0.048) legs[(v.x > 0 ? 0 : 1) + (v.z > 0 ? 0 : 2)].push(i);
}
assert.equal(mesh.skeleton.bones.length, 53);
assert.ok(legs.every((l) => l.length > 400));
let strikes = 0;
const state = animateHorse(mesh, () => strikes++);
for (let i = 0; i < 4; i++) {
  let minY = 20,
    maxY = -20,
    maxStep = 0,
    maxScale = 0,
    prev = null;
  state.gait = i;
  for (let j = 0; j < 250; j++) state.tick(1 / 120);
  strikes = 0;
  for (let t = 0; t < 250; t++) {
    state.tick(1 / 120);
    const rotations = [];
    for (let j = 0; j < 4; j++) {
      const leg = state.legs[j];
      for (let b of leg.nodes) rotations.push(b.rotation.x);
      maxScale = Math.max(maxScale, leg.nodes[1].position.y / (leg.front ? -0.346803 : -0.384298));
      let y = 30;
      for (let k = 0; k < legs[j].length; k += 4)
        y = Math.min(y, mesh.getVertexPosition(legs[j][k], v).y);
      minY = Math.min(y, minY);
      if (leg.onFloor) maxY = Math.max(maxY, y);
    }
    if (prev) maxStep = Math.max(maxStep, ...rotations.map((x, j) => Math.abs(x - prev[j])));
    prev = rotations;
  }
  console.log({ gait: ['idle', 'walk', 'trot', 'gallop'][i], strikes, minY, maxY, maxStep, maxScale });
  assert.ok(minY > -0.002 && maxY < 0.002, 'Hoof out of contact tolerance');
  assert.ok(maxStep < 0.18 && maxScale < 1.05, 'Abrupt limb motion or stretching');
  assert.ok(i ? strikes > 5 : strikes === 0, 'Unexpected hoof strikes');
}
