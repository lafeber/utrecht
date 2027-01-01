// Rain and snow: streaks or flakes in a box of air that goes along with the camera. Each falls in a loop of its own.
import * as THREE from 'three';
import { touch } from '../dom.js';
import { scene } from './engine.js';
import { unseen } from './mirror.js';
import { U } from './uniforms.js';

const N = touch ? 700 : 2200,
  g = new THREE.InstancedBufferGeometry(),
  seeds = new Float32Array(N * 4);
for (let i = 0; i < seeds.length; i++) seeds[i] = Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
g.setAttribute(
  'position',
  new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0]), 3),
);
g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
g.instanceCount = N;
const uniforms = {
    time: U.time,
    rain: U.rain,
    snow: { value: 0 },
    wind: U.wind,
    hor: U.hor,
    night: U.night,
    eye: { value: new THREE.Vector3() },
    lamps: U.lamps,
  },
  m = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 seed;uniform float time,rain,snow,wind;uniform vec3 eye;uniform vec4 lamps[8];varying vec2 q;varying float a,glow;
    void main(){
      float flake=step(rain,snow),much=max(rain,snow),v=mix(8.5+2.5*seed.w,1.05+.5*seed.w,flake);vec3 box=vec3(22.,13.,22.);
      vec3 drift=vec3(wind*mix(1.6,.7,flake),-v,wind*.5),p=seed.xyz*box+drift*time;
      if(flake>.5)p+=vec3(sin(time*1.3+seed.x*40.),0.,cos(time*1.1+seed.z*40.))*.25;
      p=mod(p-eye+box*.5,box)-box*.5+eye;
      vec3 d=normalize(drift),to=p-eye,side=normalize(cross(d,to));float ds=length(to);
      float w=mix(.0016+ds*.00045,.011,flake),l=mix(.34,.022,flake);
      vec3 up=mix(d,normalize(cross(side,to)),flake),P=p+side*position.x*w*(1.+flake*.0)-up*(position.y-.5)*l;
      q=vec2(position.x,position.y*2.-1.);a=step(seed.w,much)*smoothstep(.35,1.1,ds)*smoothstep(11.,7.,ds)*mix(.3,.85,flake);
      glow=0.;for(int i=0;i<8;i++){vec3 r=lamps[i].xyz-p;glow+=lamps[i].w/(1.+dot(r,r)*.5);}
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
    fragmentShader: `uniform vec3 hor;uniform float night,rain,snow;varying vec2 q;varying float a,glow;
    void main(){float flake=step(rain,snow),k=a*mix((1.-q.x*q.x)*(1.-q.y*q.y),smoothstep(1.,.3,length(q)),flake);if(k<.01)discard;
      gl_FragColor=vec4((hor*1.25+.04)*(1.-night*.5)+vec3(1.,.6,.28)*glow*2.5*night,k);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }),
  mesh = new THREE.Mesh(g, m);
mesh.frustumCulled = false;
mesh.visible = false;
mesh.renderOrder = 5;
scene.add(mesh);
unseen.add(mesh);
/** dry: the camera is under a bridge or under water. */
export function updateFall(eye, dry, flakes) {
  uniforms.eye.value.copy(eye);
  uniforms.snow.value = flakes;
  mesh.visible = !dry && (U.rain.value > 0.02 || flakes > 0.02);
}
