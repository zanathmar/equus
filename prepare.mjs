import { refine } from './refine.mjs';
import { bake } from './bake.mjs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read('arabian.glb');
for (let a of doc.getRoot().listAnimations()) {
  for (let t of [...a.listChannels(), ...a.listSamplers()]) t.dispose();
  a.dispose();
}
refine(doc);
bake(doc);
const armature = doc
  .getRoot()
  .listNodes()
  .find((n) => n.getName() === 'purebind_armature');
armature.setExtras({
  license: 'CC0-1.0',
  source: 'grab3d.com/models/animals/arabian-horse/',
  variant: 'Meshopt. Original animation tracks removed.',
});
await doc.transform(
  prune({ keepLeaves: true }),
  weld(),
  meshopt({
    encoder: MeshoptEncoder,
    level: 'high',
    quantizePosition: 16,
    quantizeTexcoord: 14,
    quantizeWeight: 12,
  }),
);
await io.write('src/assets/horse.glb', doc);
