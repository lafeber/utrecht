// Turns the originals in assets/ into what the game ships from src/assets/:
//   models/*.glb          -> .glb  welded, resampled, meshopt-compressed, textures as WebP
//   textures/*.{png,jpg}  -> .avif at most 2048 px; data maps (_normal, _rough, _ao) get a higher quality
// Vite adds a hash to the names. Files that have not changed are skipped.
import { mkdir, readdir, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

export async function convertModel(from, to) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(from);
  await doc.transform(
    dedup(),
    prune(),
    weld(),
    resample(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [2048, 2048] }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await io.write(to, doc);
}

export async function convertTexture(from, to) {
  const data = /_(normal|rough|ao|height)\.\w+$/.test(from);
  await sharp(from)
    .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
    .avif({ quality: data ? 80 : 60, chromaSubsampling: data ? '4:4:4' : '4:2:0' })
    .toFile(to);
}

const time = p =>
  stat(p).then(
    s => s.mtimeMs,
    () => 0,
  );

if (process.argv[1] == fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  for (const [dir, ext, types, convert] of [
    ['models', '.glb', ['.glb', '.gltf'], convertModel],
    ['textures', '.avif', ['.png', '.jpg', '.jpeg', '.webp'], convertTexture],
  ]) {
    await mkdir(join(root, 'src/assets', dir), { recursive: true });
    for (const f of await readdir(join(root, 'assets', dir))) {
      if (!types.includes(extname(f).toLowerCase())) continue;
      const from = join(root, 'assets', dir, f),
        to = join(root, 'src/assets', dir, basename(f, extname(f)) + ext);
      if ((await time(to)) > (await time(from))) continue;
      await convert(from, to);
      const kb = async p => Math.round((await stat(p)).size / 1024);
      console.log(`${dir}/${f}: ${await kb(from)} kB -> ${await kb(to)} kB`);
    }
  }
}
