import * as THREE from 'three';
import { U } from '../uniforms.js';
import { NOISE } from '../noise.js';
import { sun } from '../sun.js';
import { BEND, S, SCAN } from '../scans.js';

// Haze thickens with distance, lies low, and glows towards the sun. Water is murky: what lies below it fades quickly.
const HAZE = `{vec3 rel=(vec4(-vViewPosition,0.)*viewMatrix).xyz;float ds=max(length(rel),1e-4);vec3 vd=rel/ds;float hz=1.-exp(-vFogDepth*(.00045+uRain*.0022)*exp(-max(vd.y,0.)*6.));
  // mist lies on the water and in the streets, and is thin at the height of the roofs
  if(uMist>.01){float top=cameraPosition.y+rel.y,a=max(min(cameraPosition.y,top),uLevel),b=max(cameraPosition.y,top),sp=max(b-a,.01),m=(exp(-(a-max(uLevel,-4.))*.075)-exp(-(b-max(uLevel,-4.))*.075))/(.075*sp);hz=max(hz,1.-exp(-vFogDepth*uMist*.021*m));}
  float f=max(hz,smoothstep(fogNear,fogFar,vFogDepth));vec3 fc=fogColor+uSunC*pow(max(dot(vd,uSunD),0.),6.)*.22*(1.-uNight*.9);gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,f);
  float wy=cameraPosition.y+rel.y;
  if(uUnder>.5){float q=wy>uLevel?ds*clamp((uLevel-cameraPosition.y)/max(rel.y,1e-3),0.,1.):ds;
    // shafts of light that stand towards the sun
    vec3 sd=normalize(uSunD+vec3(0.,.8,0.)),a=normalize(cross(sd,vec3(.3,.1,.9)));vec2 sh=vec2(dot(vd,a),dot(vd,cross(sd,a)))/max(.25,1.+dot(vd,sd));
    float ray=vn(sh*9.+uTime*.12)*vn(sh*17.-uTime*.09)*smoothstep(-.4,.9,dot(vd,sd));
    gl_FragColor.rgb=mix(uMurk*(.75+1.1*smoothstep(-.7,1.,vd.y)+3.2*ray*ray*(1.-uNight)),gl_FragColor.rgb,exp(-q*.3));}
  #ifdef WET
  else if(wy<uLevel)gl_FragColor.rgb=mix(uMurk,gl_FragColor.rgb,exp(-ds*(uLevel-wy)/max(-rel.y,1e-3)*1.5));
  #endif
  }`;
/** Sunlight thrown up by the water: a net of bright lines that never lies still. */
export const NET = `float net(vec2 p,float t){vec2 q=p;float s=0.;for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.9+t*1.1+float(i)),cos(q.x*1.7-t*.9+float(i)*2.));s+=abs(sin(q.x)+cos(q.y))*.5;}return pow(max(0.,1.-s/2.1),3.)*3.;}`;

/** Snow lies on whatever looks up. */
const SNOW = `if(uSnow>.01){float ny=(vec4(normal,0.)*viewMatrix).y,lie=uSnow*smoothstep(.42,.75,ny+.12*vn(vL.xz*3.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.82,.88),lie);roughnessFactor=mix(roughnessFactor,.75,lie);}
`;
/** Street lamps nearby shine on everything; the others only make a glow on the ground. */
const LAMPS = `if(uNight>.3){vec3 lp=vec3(0.);for(int i=0;i<8;i++){if(uLamps[i].w<.01)continue;vec3 q=(viewMatrix*vec4(uLamps[i].xyz,1.)).xyz+vViewPosition;float d2=dot(q,q);q*=inversesqrt(d2);
  lp+=uLamps[i].w*(max(dot(normal,q),0.)*.85+.15)/(1.+d2*.16);}gE+=diffuseColor.rgb*lp*vec3(1.,.6,.3)*1.8*smoothstep(.3,.8,uNight);}
`;
export function patch(
  m,
  attrs,
  frag,
  { scans = false, wet = false, snow = true, vertex = '', bend = '', head = '', lib = '', attrs: own = '' } = {},
) {
  if (scans) frag = `gBump=1.;gS=gQ=vec2(0.);${frag}`;
  const base = m.onBeforeCompile; // the shadow steps
  m.customProgramCacheKey = () => frag + lib + vertex + bend + wet + snow;
  m.onBeforeCompile = s => {
    base(s);
    s.uniforms.uSunD = U.sunD;
    s.uniforms.uSunC = U.sunC;
    s.uniforms.uNight = U.night;
    s.uniforms.uTime = U.time;
    s.uniforms.uLevel = U.level;
    s.uniforms.uMurk = U.murk;
    s.uniforms.uUnder = U.under;
    Object.assign(s.uniforms, {
      uRain: U.rain,
      uDamp: U.damp,
      uMist: U.mist,
      uSnow: U.snow,
      uLamps: U.lamps,
      uNear: U.near,
    });
    if (scans) Object.assign(s.uniforms, S);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${attrs.map(([t, n]) => `attribute ${t} ${n};${n.startsWith('aP') ? 'flat ' : ''}varying ${t} v_${n};`).join('')}varying vec3 vL;${head}${own}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvL=position;${attrs.map(([, n]) => `v_${n}=${n};`).join('')}${vertex}`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `${wet ? '#define WET\n' : ''}#include <common>\n${attrs.map(([t, n]) => `${n.startsWith('aP') ? 'flat ' : ''}varying ${t} v_${n};`).join('')}varying vec3 vL;uniform float uNight,uTime,uLevel,uUnder,uRain,uDamp,uMist,uSnow;uniform vec4 uLamps[8],uNear;uniform vec3 uSunD,uSunC,uMurk,uHor,uTop;float gR,gBump;vec3 gE;${NOISE}${scans ? SCAN : ''}${head}${lib}
      float brick(vec2 p,vec2 s,float j,out float id){p.y/=s.y;float r=floor(p.y);p.x=p.x/s.x+mod(r,2.)*.5;id=h21(vec2(floor(p.x),r));vec2 f=fract(p),w=vec2(j)/s;vec2 a=smoothstep(vec2(0.),w,f)*smoothstep(vec2(0.),w,1.-f);return a.x*a.y;}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n{gR=roughness;gE=vec3(0.);vec3 C=diffuseColor.rgb;${frag}\ndiffuseColor.rgb=C;}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=gR;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${scans ? BEND : ''}${bend}`)
      .replace('#include <fog_fragment>', HAZE)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
${snow ? SNOW : ''}${LAMPS}totalEmissiveRadiance+=gE;`,
      );
  };
  return m;
}
export function std(o) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  sun.setupMaterial(m);
  return m;
}
