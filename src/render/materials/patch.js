import * as THREE from 'three';
import { U } from '../uniforms.js';
import { NOISE } from '../noise.js';
export function patch(m, attrs, frag, extra = '') {
  m.onBeforeCompile = s => {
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
        `#include <common>\n${attrs.map(([t, n]) => `${n == 'aP' ? 'flat ' : ''}varying ${t} v_${n};`).join('')}varying vec3 vL;uniform float uNight,uTime;float gR;vec3 gE;${NOISE}${extra}
      float brick(vec2 p,vec2 s,float j,out float id){p.y/=s.y;float r=floor(p.y);p.x=p.x/s.x+mod(r,2.)*.5;id=h21(vec2(floor(p.x),r));vec2 f=fract(p),w=vec2(j)/s;vec2 a=smoothstep(vec2(0.),w,f)*smoothstep(vec2(0.),w,1.-f);return a.x*a.y;}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n{gR=.9;gE=vec3(0.);vec3 C=diffuseColor.rgb;${frag}\ndiffuseColor.rgb=C;}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=gR;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gE;');
  };
  return m;
}
export const std = o => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
