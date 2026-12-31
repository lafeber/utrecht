import * as THREE from 'three';
import { $ } from '../dom.js';
import { game } from '../state.js';
import { renderer, scene, hemi } from './engine.js';
import { setSun } from './sun.js';
import { U } from './uniforms.js';
import { NOISE } from './noise.js';
import { mats } from './materials/index.js';
import { scanUrl } from './scans.js';
import list from '../materials.json';
import scans from '../assets/scans/scans.json';
export const sky = new THREE.Mesh(
  new THREE.SphereGeometry(4200, 32, 20),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: U,
    vertexShader:
      'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform float time,night;uniform vec3 top,hor,sunC,sunD;uniform sampler2D photo;uniform vec2 photoK;uniform vec3 murk;uniform float under;${NOISE}
  void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec3 c;float s=max(dot(n,sunD),0.);
  if(photoK.x>0.){
    // the upper half of a panorama, turned until its sun stands where ours does; light is stored as a square root
    float v=acos(clamp(n.y,-1.,1.))/3.14159265;vec2 uv=vec2(atan(n.x,-n.z)/6.2831853+photoK.y,1.-min(v,.497)/.53);
    c=textureLod(photo,uv,0.).rgb;
    // even sky shows the blocks of the compression: smooth it where little happens, and leave the clouds alone
    vec3 a=vec3(0.);for(int i=0;i<12;i++){float t=float(i)*2.4+h21(gl_FragCoord.xy)*6.28;a+=textureLod(photo,uv+vec2(cos(t),sin(t)*3.8)*(float(i)+1.)*.00042,0.).rgb/12.;}
    vec3 e=abs(a-c);c=mix(a,c,smoothstep(.012,.04,max(e.r,max(e.g,e.b))));c*=c*photoK.x;c=mix(c,dot(c,vec3(.33))*vec3(.62,.9,1.7),night*step(.6,night)*.8);c=mix(hor,c,smoothstep(-.01,.13,n.y));
    c+=sunC*pow(s,1800.)*14.*(1.-night);
    c=mix(c,hor*vec3(.42,.38,.33),smoothstep(-.02,-.2,n.y)); // below the horizon: what the ground throws back
  }else{
    c=mix(hor,top,pow(h,.5));c+=sunC*(pow(s,900.)*8.+pow(s,14.)*.22)*(1.-night*.8);
    vec2 q=n.xz/(h+.16)*1.7+time*.006;float cl=smoothstep(.46,.78,fbm(q))*smoothstep(.015,.2,h);
    c=mix(c,mix(vec3(1.),sunC,.35)*mix(1.,.09,night)*(.82+.25*fbm(q*2.+sunD.xz)),cl*.8);
  }
  if(under>.5)c=murk*(1.+.9*n.y);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`,
  }),
);
sky.renderOrder = -1;
sky.frustumCulled = false;
scene.add(sky);
// The photo sets the height of the sun, except in the evening: there it has all but gone, and ours lingers a little.
export const TIMES = [
  { name: 'Afternoon', el: 46, az: 215, sun: 0xfff1da, I: 3.4, top: 0x3f7fc4, hor: 0xc4dbe8, h: 1.25, n: 0, ex: 0.85 },
  { name: 'Evening', el: 11, az: 262, sun: 0xffa55c, I: 3.6, top: 0x4a74ad, hor: 0xf2cfa4, h: 1, n: 0.22, ex: 0.92 },
  { name: 'Night', el: 48, az: 150, sun: 0x9fb8ff, I: 0.7, top: 0x050a1c, hor: 0x1d2742, h: 0.5, n: 1, ex: 1.15 },
];
// what murky canal water looks like from within, in the light of that hour
const MURK = [
  [0.058, 0.066, 0.034],
  [0.05, 0.045, 0.022],
  [0.0035, 0.006, 0.009],
];
const GAIN = [1, 0.36, 0.05]; // the photos were not taken with one and the same exposure
const pm = new THREE.PMREMGenerator(renderer),
  envScene = new THREE.Scene(),
  photos = [];
let envRT;
/** Fetches the photo for a time of day; once it is in, sky and light change over to it. */
export function loadSky(i) {
  photos[i] ??= (async () => {
    const { id } = list.skies[i],
      t = await new THREE.TextureLoader().loadAsync(scanUrl(`${id}.webp`));
    t.wrapS = THREE.RepeatWrapping;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    // the haze takes the colour of the lowest strip of sky
    const c = document.createElement('canvas').getContext('2d'),
      { width, height } = t.image,
      y = Math.round((height * 0.462) / 0.53);
    c.canvas.width = c.canvas.height = 32;
    c.drawImage(t.image, 0, y, width, Math.round((height * 0.03) / 0.53), 0, 0, 32, 32);
    const px = c.getImageData(0, 0, 32, 32).data,
      hor = [0, 0, 0],
      k = scans.skies[id].range * GAIN[i];
    for (let q = 0; q < px.length; q++) if (q % 4 < 3) hor[q % 4] += ((px[q] / 255) ** 2 * k) / 1024;
    Object.assign(TIMES[i], {
      photo: t,
      k,
      hor: i == 2 ? new THREE.Color(TIMES[2].hor) : new THREE.Color(...hor),
      turn: scans.skies[id].sun[0] - TIMES[i].az / 360,
    });
    if (game.tod == i) setTime(i);
  })().catch(e => console.warn('No photo of the sky, a drawn one instead.', e));
  return photos[i];
}
export function setTime(i) {
  game.tod = i;
  const t = TIMES[i],
    e = (t.el * Math.PI) / 180,
    a = (t.az * Math.PI) / 180;
  U.sunD.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  U.sunC.value.set(t.sun);
  U.top.value.set(t.top);
  U.hor.value.set(t.hor);
  U.night.value = t.n;
  U.murk.value.setRGB(...MURK[i]);
  U.photo.value = t.photo ?? null;
  U.photoK.value.set(t.k ?? 0, t.turn ?? 0);
  setSun(t.sun, t.I * 1.3);
  hemi.color.set(t.hor).lerp(new THREE.Color(t.top), 0.3);
  hemi.intensity = t.h * (t.photo && t.n < 1 ? 0.18 : 0.4);
  scene.fog.color.set(t.hor);
  renderer.toneMappingExposure = t.ex;
  scene.remove(sky);
  envScene.add(sky);
  envRT?.dispose();
  envRT = pm.fromScene(envScene, 0, 1, 6000);
  scene.add(sky);
  scene.environment = envRT.texture;
  scene.environmentIntensity = t.photo ? (t.n == 1 ? 1.6 : 0.9) : 0.6;
  loadSky(i);
  $('bTime').textContent = TIMES[(i + 1) % 3].name;
  {
    mats.lampHead.emissiveIntensity = t.n * 6;
    mats.pool.opacity = t.n > 0.5 ? 0.34 : t.n * 0.3;
  }
}
