import { SRGBColorSpace, RepeatWrapping, TextureLoader } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Everything "npm run assets" made, by name. Vite turns each into a hashed address.
const urls = import.meta.glob('../assets/**/*.{glb,avif}', { eager: true, query: '?url', import: 'default' });
const find = path => {
  const url = urls[`../assets/${path}`];
  if (!url) throw new Error(`Asset "${path}" does not exist. Add the original to assets/ and run "npm run assets".`);
  return url;
};
const models = new Map(),
  gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
  textures = new TextureLoader();

/** Loads models/<name>.glb once and resolves to its glTF. */
export function loadModel(name) {
  if (!models.has(name)) models.set(name, gltf.loadAsync(find(`models/${name}.glb`)));
  return models.get(name);
}

/** Loads textures/<name>.avif as a repeating texture; pass colour = false for normal, roughness and AO maps. */
export async function loadTexture(name, colour = true) {
  const t = await textures.loadAsync(find(`textures/${name}.avif`));
  t.wrapS = t.wrapT = RepeatWrapping;
  if (colour) t.colorSpace = SRGBColorSpace;
  return t;
}
