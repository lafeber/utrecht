import * as THREE from 'three';
import { game } from '../state.js';
import { renderer, scene, hemi } from './engine.js';
import { setSun } from './sun.js';
import { U } from './uniforms.js';
import { NOISE } from './noise.js';
import { mats } from './materials/index.js';
import { scanUrl } from './scans.js';
import { touch } from '../dom.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { DAYS, darkness, light, skies, sunAt } from './solar.js';
import { now as weather, updateWeather } from './weather.js';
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
    vec3 e=abs(a-c);c=mix(a,c,smoothstep(.012,.04,max(e.r,max(e.g,e.b))));c*=c*photoK.x;c=mix(c,dot(c,vec3(.33))*vec3(.62,.9,1.7),smoothstep(.85,1.,night)*.8);c=mix(hor,c,smoothstep(-.01,.13,n.y));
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

// Seven panoramas in the order of materials.json, mixed into one picture by the hour and the weather. Each is turned until
// its sun stands where ours does. The photos were not taken with one and the same exposure, hence the gains.
const GAIN = [1, 0.36, 0.05, 0.34, 0.17, 0.34, 0.34],
  photos = list.skies.map(() => null),
  W = touch ? 1024 : 2048,
  mixed = new THREE.WebGLRenderTarget(W, Math.round(W * 0.265), {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    wrapS: THREE.RepeatWrapping,
  }),
  blank = new THREE.DataTexture(new Uint8Array(4), 1, 1),
  blend = new FullScreenQuad(
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...Object.fromEntries(photos.map((_, i) => [`p${i}`, { value: blank }])),
        k: { value: photos.map(() => 0) },
        turn: { value: photos.map(() => 0) },
        tint: { value: new THREE.Color(1, 1, 1) },
      },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u;uniform float k[7],turn[7];uniform vec3 tint;${photos.map((_, i) => `uniform sampler2D p${i};`).join('')}
        void main(){vec3 s=vec3(0.),c;${photos.map((_, i) => `if(k[${i}]>0.){c=texture2D(p${i},vec2(u.x+turn[${i}],u.y)).rgb;s+=c*c*k[${i}];}`).join('')}gl_FragColor=vec4(sqrt(s*tint),1.);}`,
    }),
  ),
  pm = new THREE.PMREMGenerator(renderer),
  envScene = new THREE.Scene(),
  col = new THREE.Color(),
  hor = new THREE.Color();
mixed.texture.wrapS = THREE.RepeatWrapping;
let envRT;
async function fetchSky(i) {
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
    low = [0, 0, 0],
    k = scans.skies[id].range * GAIN[i];
  for (let q = 0; q < px.length; q++) if (q % 4 < 3) low[q % 4] += ((px[q] / 255) ** 2 * k) / 1024;
  return { t, k, low, sun: scans.skies[id].sun[0] };
}
/** Resolves when every photo that the present sky needs is there. */
export const skyReady = () => Promise.all(photos.map(p => p?.wait));
const ease = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
/** Lights the city for the hour and the weather of now. */
export function relight() {
  const h = game.seconds / 3600,
    day = DAYS[Math.round(U.season.value) % 4],
    { el, az } = sunAt(h, day),
    w = skies(el, h < 13, weather.cloud, weather.mist),
    dark = darkness(el),
    L = light(el),
    up = ease(-7, 12, el), // what daylight is left for clouds and mist
    A = az * (Math.PI / 180),
    clear = 1 - weather.cloud * 0.965,
    haze = 1 - weather.mist * 0.62;
  game.dark = dark;
  // the disc never sinks below the roofs at once: its last light grazes them
  const a = L.moon ? 2.6 : A,
    e = L.moon ? 0.84 : Math.max(el, 3) * (Math.PI / 180);
  U.sunD.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  U.sunC.value.setRGB(...L.c).multiplyScalar((L.moon ? 0.25 : Math.min(1, L.I / 2)) * clear * haze);
  U.night.value = dark;
  const q = blend.material.uniforms;
  let all = true,
    any = false;
  hor.setRGB(0, 0, 0);
  w.forEach((v, i) => {
    q.k.value[i] = 0;
    if (v < 0.004) return;
    photos[i] ??= {
      wait: fetchSky(i).then(
        p => ((photos[i].p = p), (due = 0)),
        e => console.warn('No photo of the sky, a drawn one instead.', e),
      ),
    };
    const p = photos[i].p;
    if (!p) return (all = false);
    any = true;
    const g = v * (i > 4 ? 0.035 + 0.965 * up : 1);
    q.k.value[i] = p.k * g;
    q.turn.value[i] = p.sun - (i == 2 ? 150 : az) / 360;
    q[`p${i}`].value = p.t;
    if (i == 2) hor.add(col.set(0x1d2742).multiplyScalar(v));
    else hor.add(col.setRGB(...p.low).multiplyScalar(g));
  });
  const photo = any && all;
  // without photos: a drawn sky
  U.top.value
    .set(0x3f7fc4)
    .lerp(col.set(0x4a74ad), 1 - ease(4, 30, el))
    .lerp(col.set(0x050a1c), dark)
    .lerp(col.set(0x7d8790).multiplyScalar(0.1 + 0.9 * up), weather.cloud);
  if (!photo)
    hor
      .set(0xc4dbe8)
      .lerp(col.set(0xf2cfa4), (1 - ease(4, 26, el)) * (1 - dark))
      .lerp(col.set(0x1d2742), dark);
  U.hor.value.copy(hor);
  U.photo.value = photo ? mixed.texture : null;
  U.photoK.value.set(photo ? 1 : 0, 0);
  if (photo) {
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(mixed);
    blend.render(renderer);
    renderer.setRenderTarget(was);
  }
  U.murk.value
    .setRGB(0.058, 0.066, 0.034)
    .lerp(col.setRGB(0.05, 0.045, 0.022), (1 - ease(6, 30, el)) * 0.8)
    .lerp(col.setRGB(0.0035, 0.006, 0.009), dark);
  setSun(col.setRGB(...L.c), L.I * 1.3 * clear * haze);
  hemi.color.copy(hor).lerp(U.top.value, 0.3);
  hemi.intensity = THREE.MathUtils.lerp(photo ? 0.22 : 0.5, 0.2, dark) * (1 + 0.5 * weather.snow);
  scene.fog.color.copy(hor);
  renderer.toneMappingExposure = 0.85 + 0.3 * dark;
  scene.remove(sky);
  envScene.add(sky);
  envRT?.dispose();
  envRT = pm.fromScene(envScene, 0, 1, 6000);
  scene.add(sky);
  scene.environment = envRT.texture;
  scene.environmentIntensity = (photo ? 0.9 + 0.7 * ease(0.8, 1, dark) : 0.6) * (1 + 0.25 * weather.cloud * (1 - dark));
  mats.lampHead.emissiveIntensity = ease(0.3, 0.75, dark) * 6;
  mats.pool.opacity = ease(0.35, 0.9, dark) * 0.2;
  last = { el, s: U.season.value };
}
let due = 0,
  last = null,
  rush = null;
/** Minutes of the day that pass in a second. 0: time stands still; 1/60: as in the real world. */
export const flow = { rate: 0.5 };
/** Lets the clock run on to an hour of the day, in a few seconds. */
export function runTo(seconds) {
  const d = (((seconds - game.seconds) % 86400) + 86400) % 86400;
  rush = { from: game.seconds, by: d, t: 0 };
}
export function setClock(seconds) {
  rush = null;
  game.seconds = seconds;
  due = 0;
}
/** Once per frame: the clock, the weather, and now and then the light. */
export function updateSky(dt, still = false) {
  if (rush) {
    rush.t = Math.min(1, rush.t + dt / 3.2);
    game.seconds = (rush.from + rush.by * ease(0, 1, rush.t)) % 86400;
    if (rush.t == 1) rush = null;
  } else if (!still) game.seconds = (game.seconds + dt * 60 * flow.rate) % 86400;
  const changed = updateWeather(dt);
  due -= dt;
  if (due > 0 && !(changed && due < 0.8)) return;
  const { el } = sunAt(game.seconds / 3600, DAYS[Math.round(U.season.value) % 4]);
  if (
    due < -1e8 ||
    !last ||
    changed ||
    rush ||
    Math.abs(el - last.el) > 0.5 ||
    last.s != U.season.value ||
    photos.some(p => p?.p && !p.seen)
  ) {
    for (const p of photos) if (p?.p) p.seen = true;
    relight();
    due = rush ? 0.09 : 1;
  } else due = 0.3;
}
