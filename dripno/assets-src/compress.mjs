// Weld, simplify, quantize and meshopt-compress the raw Blender exports.
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, dedup, prune, meshopt, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import fs from 'node:fs';
const [raw, out] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const jobs = [
  ['sneaker', 'sneaker', 0.42, 0.0006],
  ['sneaker', 'sneaker-lite', 0.1, 0.004],
  ['figure', 'figure', 0.55, 0.0004],
  ['figure', 'figure-lite', 0.2, 0.0016],
  ['type', 'type', 1, 0],
];
const tris = (d) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
for (const [src, dst, ratio, error] of jobs) {
  const doc = await io.read(`${raw}/${src}.glb`);
  const before = tris(doc);
  await doc.transform(dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH] }), weld());
  if (error) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error }));
  await doc.transform(prune({ keepAttributes: true, keepExtras: true, propertyTypes: [PropertyType.ACCESSOR, PropertyType.NODE, PropertyType.MESH] }), reorder({ encoder: MeshoptEncoder }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14 }));
  await io.write(`${out}/${dst}.glb`, doc);
  console.log(dst, before, '->', tris(doc), 'tris', (fs.statSync(`${out}/${dst}.glb`).size / 1024) | 0, 'KB');
}
fs.copyFileSync(`${raw}/type.json`, `${out}/type.json`);
