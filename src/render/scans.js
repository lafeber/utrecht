// Photographed surfaces: sixteen scans in two texture arrays, one with colours and one with slope and roughness.
// Until they are in, every layer is one even colour, so the game can start without waiting.
import * as THREE from 'three';
import { touch } from '../dom.js';
import list from '../materials.json';
import data from '../assets/scans/scans.json';
import { renderer } from './engine.js';

const urls = import.meta.glob('../assets/scans/*.{avif,webp}', { eager: true, query: '?url', import: 'default' });
export const scanUrl = file => urls[`../assets/scans/${file}`];
const layers = list.textures,
  srgb = v => Math.round(255 * v ** (1 / 2.2));

function array(size, colour) {
  const t = new THREE.DataArrayTexture(new Uint8Array(size * size * layers.length * 4), size, size, layers.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
const plainA = array(1, true),
  plainN = array(1, false);
layers.forEach(({ id }, i) => {
  plainA.image.data.set([...data.means[id].map(srgb), 255], i * 4);
  plainN.image.data.set([128, 128, 220, 255], i * 4);
});
export const S = {
  scanA: { value: plainA },
  scanN: { value: plainN },
  // how deep its joints are, in metres
  scanD: { value: layers.map(l => l.relief ?? 0) },
  // colour a scan has on average, and how many times it fits in a metre
  scanM: { value: layers.map(({ id, size }) => new THREE.Vector4(...data.means[id], 1 / size)) },
};

/** Fetches the scans and swaps them in, both arrays at once. */
export async function loadScans() {
  const size = touch ? 512 : 1024,
    canvas = document.createElement('canvas'),
    c = canvas.getContext('2d', { willReadFrequently: true });
  canvas.width = canvas.height = size;
  const a = array(size, true),
    n = array(size, false);
  await Promise.all(
    layers.flatMap(({ id }, i) =>
      [
        ['a', a],
        ['n', n],
      ].map(async ([kind, t]) => {
        const blob = await (await fetch(scanUrl(`${id}_${kind}.avif`))).blob(),
          bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none' });
        c.drawImage(bitmap, 0, 0, size, size);
        bitmap.close();
        t.image.data.set(c.getImageData(0, 0, size, size).data, i * size * size * 4);
      }),
    ),
  );
  // heights go where the colours leave room: in the alpha of the first array
  await Promise.all(
    layers.map(async ({ id, relief }, i) => {
      if (!relief) return;
      const bitmap = await createImageBitmap(await (await fetch(scanUrl(`${id}_h.avif`))).blob());
      c.drawImage(bitmap, 0, 0, size, size);
      bitmap.close();
      const h = c.getImageData(0, 0, size, size).data,
        to = a.image.data,
        o = i * size * size * 4;
      for (let k = 0; k < h.length; k += 4) to[o + k + 3] = h[k];
    }),
  );
  for (const [t, k] of [
    [a, 'scanA'],
    [n, 'scanN'],
  ]) {
    renderer.initTexture(t);
    S[k].value = t;
  }
}

/* For the shaders. scan() reads layer `k` at `q` metres (right, up). It leaves the slope and the direction of `q` in gS
   and gQ, so the light can follow, the roughness in gR, and returns the colour with 1 as its average: multiply it
   with the colour a surface should have. */
export const SCAN = `precision highp sampler2DArray;uniform sampler2DArray scanA,scanN;uniform vec4 scanM[${layers.length}];uniform float scanD[${layers.length}];vec2 gS,gQ;
  vec3 scan(int k,vec2 q,float size){
    vec4 m=scanM[k];vec2 uv=vec2(q.x,-q.y)*m.w/size;vec3 t=vec3(uv,float(k)),n=texture(scanN,t).xyz;
    gS=n.xy*2.-1.;gQ=q;gR=n.z;return texture(scanA,t).rgb/m.rgb;}
  float heightAt(int k,vec2 q){return texture(scanA,vec3(vec2(q.x,-q.y)*scanM[k].w,float(k))).a;}
  // Bricks that stand out: follows the eye into the joints. t: how far it moves along the wall per metre of depth.
  vec2 relief(int k,vec2 q,vec2 t,float px){
    float D=scanD[k]*(1.-smoothstep(.0025,.006,px));if(D<1e-4)return q;t=clamp(t,-3.,3.);
    vec2 gx=dFdx(q)*scanM[k].w,gy=dFdy(q)*scanM[k].w;float d=0.,last=0.,h0=0.;gx.y=-gx.y;gy.y=-gy.y;
    for(int i=0;i<14;i++){vec2 p=q+t*d;float h=(1.-textureGrad(scanA,vec3(vec2(p.x,-p.y)*scanM[k].w,float(k)),gx,gy).a)*D;
      if(d>=h){float a=d-h,b=h0-last;d=mix(d,last,clamp(a/max(a+b,1e-5),0.,1.));break;}last=d;h0=h;d+=D/13.;}
    return q+t*d;}
  // for loose surfaces such as grass: a second reading, turned and shifted, breaks the repetition
  vec3 scanLoose(int k,vec2 q,float size){
    vec3 a=scan(k,q,size);vec2 s=gS;float r=gR,w=smoothstep(.42,.58,fbm(q*.37));
    vec3 b=scan(k,vec2(q.y,-q.x)*.83+vec2(3.7,1.9),size);gS=mix(s,vec2(-gS.y,gS.x),w);gR=mix(r,gR,w);gQ=q;return mix(a,b,w);}`;

/** Bends the normal along the slope the scan left behind. */
export const BEND = `{vec3 e0=dFdx(vViewPosition),e1=dFdy(vViewPosition);vec2 q0=dFdx(gQ),q1=dFdy(gQ);float d=q0.x*q1.y-q0.y*q1.x;
  if(abs(d)>1e-12){vec3 T=-(e0*q1.y-e1*q0.y)/d,Bt=-(e1*q0.x-e0*q1.x)/d;
  normal=normalize(normal+(T*gS.x+Bt*gS.y)*gBump);}}`;
