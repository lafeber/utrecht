import * as THREE from 'three';
import { NET, patch, std } from './patch.js';
import { ground } from './ground.js';
import { signs } from '../signs.js';
import { water, waterNear } from './water.js';
import { wall } from './wall.js';
import { building } from './building.js';
function glow() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'),
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff');
  r.addColorStop(0.4, '#666');
  r.addColorStop(1, '#000');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
// doors of vehicles slide out and along; aOpen: how far those on the right and the left are open, whether this part shows
// head lights (1) or tail lights (-1), and how much light there is inside
const OPEN = `if(aDoor.y!=0.){float o_=aDoor.y>0.?aOpen.x:aOpen.y;transformed.z+=aDoor.x*o_;transformed.x+=aDoor.y*.075*smoothstep(0.,.15,o_);}`,
  DOORS = [
    ['vec3', 'aDoor'],
    ['vec4', 'aOpen'],
  ];
export const mats = {
  // what lies beyond the loaded tiles: a hazy suggestion of more city
  beyond: patch(
    std({}),
    [],
    `vec2 p=vL.xz;C=mix(vec3(.3,.25,.21),vec3(.17,.22,.12),smoothstep(.42,.6,fbm(p*.008)));C*=.8+.4*fbm(p*.05);`,
  ),
  ground,
  water,
  waterNear,
  // the bed of a canal
  mud: patch(
    std({}),
    [],
    `vec2 p=vec2(vL.x,-vL.z);C=vec3(.1,.085,.05)*scanLoose(15,p,1.);gR=1.;gE=C*uSunC*net(p*1.5,uTime)*.9*(1.-uNight);`,
    {
      scans: true,
      wet: true,
      head: NET,
    },
  ),
  wall,
  build: building,
  leaf: patch(
    std({ vertexColors: true, side: THREE.DoubleSide }),
    [],
    `if(C.g>C.r*1.05){float a=vn(vL.xy*7.+vL.z*5.3),b=vn(vL.zy*8.1+vL.x*4.7);if(a+b<.72)discard;C*=.55+.85*vn(vL.xz*11.+vL.y*13.);}`,
  ),
  prop: patch(std({ vertexColors: true, roughness: 0.55 }), [], 'C*=1.-.3*uDamp;gR*=1.-.5*uDamp;', { wet: true }),
  // paint and glass that shine; dark parts are windows
  car: patch(
    std({ vertexColors: true, roughness: 0.3, metalness: 0.1 }),
    [],
    'float dk=max(C.r,max(C.g,C.b));gR=dk<.02?.06:.28;',
  ),
  coach: patch(
    std({ vertexColors: true, roughness: 0.34, metalness: 0.08, side: THREE.DoubleSide }),
    DOORS,
    `float L=v_aDoor.y==0.?floor(v_aDoor.z+.5):0.;
    if(L==1.){float on=step(.5,v_aOpen.z);C=mix(vec3(.55),vec3(1.),on);gE+=vec3(1.,.93,.8)*on*(.45+3.*uNight);}
    else if(L==2.){float on=step(v_aOpen.z,-.5);C*=mix(.35,1.,on);gE+=vec3(1.,.04,.015)*on*(.3+1.6*uNight);}
    else if(L==3.){gE+=vec3(1.,.95,.86)*(.25+1.2*uNight)*v_aOpen.w;}
    else if(L==4.){gR=.75;gE+=C*vec3(1.,.95,.86)*(.2+.5*uNight)*v_aOpen.w;}
    else{C*=.93+.1*fbm(vL.yz*1.3);C*=mix(.72,1.,smoothstep(.2,1.5,vL.y));gR=mix(.62,gR,smoothstep(.3,1.3,vL.y));}`,
    { wet: true, vertex: OPEN },
  ),
  // windows one can look through: clear from the front, a mirror from the side
  pane: patch(
    std({
      color: 0x0b1114,
      roughness: 0.04,
      metalness: 0.1,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
    }),
    DOORS,
    `float fr=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),3.);diffuseColor.a=mix(.3,.9,fr);`,
    { vertex: OPEN },
  ),
  // small lamps on a string
  bulb: patch(std({ color: 0xffe2b0 }), [], 'gE+=vec3(1.,.66,.3)*(.25+5.*uNight);'),
  // cornices, pipes, chimneys: painted wood, stone, zinc; a little weathered
  trim: patch(
    std({ vertexColors: true, roughness: 0.62 }),
    [],
    `C*=.8+.3*fbm(vL.xz*.9+vL.y*1.3);float dg=max(C.r,max(C.g,C.b));gR=dg<.07?.18:.62;`,
    { wet: true },
  ),
  lampHead: patch(std({ color: 0xfff0d0, emissive: 0xffb35c, emissiveIntensity: 0 }), [], ''),
  pool: new THREE.MeshBasicMaterial({
    color: 0xffa64d,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    map: glow(),
  }),
};

/** The boards of one tile, with the names that are on them. */
export const signBoards = names =>
  patch(std({ map: signs(names), roughness: 0.5, side: THREE.DoubleSide }), [], 'gE+=C*uNight*.55;');

/** Signs with lamps that say where a bus or train goes: a sheet of 4 columns, aCell tells which one. */
export const lampSigns = (map, rows) =>
  patch(std({ map, roughness: 0.4 }), [['float', 'aCell']], 'gE+=C*(1.1+.5*uNight);C*=.25;', {
    snow: false,
    vertex: `vMapUv=(vec2(mod(aCell,4.),${rows}.-1.-floor(aCell/4.))+uv)/vec2(4.,${rows}.);`,
  });
