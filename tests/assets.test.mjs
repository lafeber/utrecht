import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Document, NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { convertModel, convertTexture } from '../scripts/assets.mjs';

const dir = await mkdtemp(join(tmpdir(), 'assets-'));

test('a model gets smaller and still loads in three.js', async () => {
  const doc = new Document(),
    buffer = doc.createBuffer(),
    n = 40,
    pos = [],
    index = [];
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) pos.push(x / n, Math.sin(x / 5) / 9, y / n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = y * (n + 1) + x;
      index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
    }
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(index)).setBuffer(buffer));
  doc.createScene().addChild(doc.createNode('sheet').setMesh(doc.createMesh().addPrimitive(prim)));
  const from = join(dir, 'a.glb'),
    to = join(dir, 'b.glb');
  await new NodeIO().write(from, doc);
  await convertModel(from, to);
  const [before, after] = await Promise.all([readFile(from), readFile(to)]);
  assert.ok(after.length < before.length / 3, `${before.length} -> ${after.length}`);
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(after.buffer.slice(after.byteOffset, after.byteOffset + after.length), '');
  let triangles = 0;
  gltf.scene.traverse(o => o.isMesh && (triangles += o.geometry.index.count / 3));
  assert.equal(triangles, n * n * 2);
});

test('a texture becomes AVIF of at most 2048 pixels', async () => {
  const from = join(dir, 'brick.png'),
    to = join(dir, 'brick.avif');
  await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#a43' } })
    .png()
    .toFile(from);
  await convertTexture(from, to);
  const { format, width, height } = await sharp(to).metadata();
  assert.deepEqual([format, width, height], ['heif', 2048, 1024]);
});
