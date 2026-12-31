import * as THREE from 'three';
import { U } from '../uniforms.js';
import { NOISE } from '../noise.js';
import { sun } from '../sun.js';

// Haze thickens with distance, lies low, and glows towards the sun.
const HAZE = `{vec3 vd=normalize((vec4(-vViewPosition,0.)*viewMatrix).xyz);float hz=1.-exp(-vFogDepth*.00045*exp(-max(vd.y,0.)*6.));
  float f=max(hz,smoothstep(fogNear,fogFar,vFogDepth));vec3 fc=fogColor+uSunC*pow(max(dot(vd,uSunD),0.),6.)*.22*(1.-uNight*.9);gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,f);}`;

export function patch(m, attrs, frag, extra = '') {
  const base = m.onBeforeCompile; // the shadow steps
  m.customProgramCacheKey = () => frag + extra;
  m.onBeforeCompile = s => {
    base(s);
    s.uniforms.uSunD = U.sunD;
    s.uniforms.uSunC = U.sunC;
    s.uniforms.uNight = U.night;
    s.uniforms.uTime = U.time;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${attrs.map(([t, n]) => `attribute ${t} ${n};${n == 'aP' ? 'flat ' : ''}varying ${t} v_${n};`).join('')}varying vec3 vL;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvL=position;${attrs.map(([, n]) => `v_${n}=${n};`).join('')}`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${attrs.map(([t, n]) => `${n == 'aP' ? 'flat ' : ''}varying ${t} v_${n};`).join('')}varying vec3 vL;uniform float uNight,uTime;uniform vec3 uSunD,uSunC;float gR;vec3 gE;${NOISE}${extra}
      float brick(vec2 p,vec2 s,float j,out float id){p.y/=s.y;float r=floor(p.y);p.x=p.x/s.x+mod(r,2.)*.5;id=h21(vec2(floor(p.x),r));vec2 f=fract(p),w=vec2(j)/s;vec2 a=smoothstep(vec2(0.),w,f)*smoothstep(vec2(0.),w,1.-f);return a.x*a.y;}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n{gR=roughness;gE=vec3(0.);vec3 C=diffuseColor.rgb;${frag}\ndiffuseColor.rgb=C;}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=gR;')
      .replace('#include <fog_fragment>', HAZE)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gE;');
  };
  return m;
}
export function std(o) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  sun.setupMaterial(m);
  return m;
}
