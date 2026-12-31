import * as THREE from 'three';
import { $ } from '../dom.js';
import { game } from '../state.js';
import { renderer, scene, hemi } from './engine.js';
import { setSun } from './sun.js';
import { U } from './uniforms.js';
import { NOISE } from './noise.js';
import { mats } from './materials/index.js';
export const sky = new THREE.Mesh(
  new THREE.SphereGeometry(1300, 32, 20),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: U,
    vertexShader:
      'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform float time,night;uniform vec3 top,hor,sunC,sunD;${NOISE}
  void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec3 c=mix(hor,top,pow(h,.5));float s=max(dot(n,sunD),0.);
  c+=sunC*(pow(s,900.)*8.+pow(s,14.)*.22)*(1.-night*.8);
  vec2 q=n.xz/(h+.16)*1.7+time*.006;float cl=smoothstep(.46,.78,fbm(q))*smoothstep(.015,.2,h);
  c=mix(c,mix(vec3(1.),sunC,.35)*mix(1.,.09,night)*(.82+.25*fbm(q*2.+sunD.xz)),cl*.8);
  c+=night*step(.9975,h21(floor(n.xz/(h+.3)*190.)))*(1.-cl)*smoothstep(.05,.3,h);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`,
  }),
);
sky.renderOrder = -1;
sky.frustumCulled = false;
scene.add(sky);
export const TIMES = [
  { name: 'Afternoon', el: 38, az: 215, sun: 0xfff1da, I: 3.4, top: 0x3f7fc4, hor: 0xc4dbe8, h: 1.25, n: 0, ex: 0.85 },
  { name: 'Evening', el: 13, az: 262, sun: 0xffb46b, I: 3.6, top: 0x4a74ad, hor: 0xf2cfa4, h: 1, n: 0.22, ex: 0.92 },
  { name: 'Night', el: 32, az: 150, sun: 0x9fb8ff, I: 0.45, top: 0x050a1c, hor: 0x1d2742, h: 0.5, n: 1, ex: 1.15 },
];
const pm = new THREE.PMREMGenerator(renderer),
  envScene = new THREE.Scene();
let envRT;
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
  setSun(t.sun, t.I * 1.3);
  hemi.color.set(t.hor).lerp(new THREE.Color(t.top), 0.3);
  hemi.intensity = t.h * 0.4;
  scene.fog.color.set(t.hor);
  renderer.toneMappingExposure = t.ex;
  scene.remove(sky);
  envScene.add(sky);
  envRT?.dispose();
  envRT = pm.fromScene(envScene, 0, 1, 2000);
  scene.add(sky);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.6;
  $('bTime').textContent = TIMES[(i + 1) % 3].name;
  {
    mats.lampHead.emissiveIntensity = t.n * 6;
    mats.pool.opacity = t.n > 0.5 ? 0.34 : t.n * 0.3;
  }
}
