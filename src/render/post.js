// From scene to screen: ambient occlusion, bloom, tone mapping, a little grading.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { touch } from '../dom.js';
import { camera, renderer, scene } from './engine.js';
import { mirror, mirrored } from './mirror.js';
import { U } from './uniforms.js';

const HALF = { type: THREE.HalfFloatType };
const main = new THREE.WebGLRenderTarget(1, 1, { ...HALF, samples: 4 });
main.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
const joined = new THREE.WebGLRenderTarget(1, 1, HALF),
  occlusion = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.6, 1.1);
/** Which costly effects are on; see effects.js. */
export const effects = { mirror: !touch, ao: !touch, bloom: !touch };
/** The lens of photo mode. open: how much is blurred; focus: metres. */
export const lens = { open: 0, focus: 8 };

const vertexShader = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const DEPTH = `uniform sampler2D tDepth;uniform mat4 inv;uniform vec2 near;
float zAt(vec2 uv){float d=texture2D(tDepth,uv).r;return near.x*near.y/(near.y-d*(near.y-near.x));}
vec3 posAt(vec2 uv){float z=zAt(uv);vec4 p=inv*vec4(uv*2.-1.,1.,1.);vec3 r=p.xyz/p.w;return r*(z/-r.z);}`;
const shared = {
  tDepth: { value: main.depthTexture },
  inv: { value: camera.projectionMatrixInverse },
  near: { value: new THREE.Vector2(camera.near, camera.far) },
};
const quad = (uniforms, fragmentShader) =>
  new FullScreenQuad(
    new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false }),
  );

// How much of the sky a point sees, from the depth of its surroundings: corners, eaves, kerbs, under bridges.
const aoQuad = quad(
  { ...shared, px: { value: new THREE.Vector2() }, scale: { value: 1 } },
  `varying vec2 vUv;uniform vec2 px;uniform float scale;${DEPTH}
  void main(){
    float z=zAt(vUv);if(z>260.){gl_FragColor=vec4(1.);return;}
    vec3 p=posAt(vUv),r=posAt(vUv+vec2(px.x,0.))-p,l=p-posAt(vUv-vec2(px.x,0.)),u=posAt(vUv+vec2(0.,px.y))-p,d=p-posAt(vUv-vec2(0.,px.y));
    vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
    float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,sum=0.;
    for(int i=0;i<16;i++){
      float t=(float(i)+.5)/16.,rad=mix(.12,2.2,t*t);a+=2.39996;
      vec2 s=vUv+vec2(cos(a),sin(a))*vec2(scale*px.x/px.y,scale)*rad/z;
      if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)continue;
      vec3 v=posAt(s)-p;float q=length(v);
      sum+=max(0.,dot(n,v/max(q,1e-3))-.12)*smoothstep(3.2,.4,q);
    }
    gl_FragColor=vec4(mix(clamp(1.-sum/16.*2.6,0.,1.),1.,smoothstep(120.,260.,z)));
  }`,
);
const joinQuad = quad(
  {
    ...shared,
    tScene: { value: main.texture },
    tAo: { value: occlusion.texture },
    px: { value: new THREE.Vector2() },
    ao: { value: 1 },
  },
  `varying vec2 vUv;uniform sampler2D tScene,tAo;uniform vec2 px;uniform float ao;${DEPTH}
  void main(){
    vec3 c=min(texture2D(tScene,vUv).rgb,vec3(24.));
    if(ao>.5){
      float z=zAt(vUv),s=0.,w=0.;
      for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){vec2 q=vUv+vec2(float(x),float(y))*px;float k=exp(-abs(zAt(q)-z)*6./max(z*.1,.5));s+=texture2D(tAo,q).r*k;w+=k;}
      float o=s/w,lum=dot(c,vec3(.2126,.7152,.0722));
      c*=mix(o,1.,smoothstep(.35,2.2,lum)*.75); // sunlit places keep their light
    }
    gl_FragColor=vec4(c,1.);
  }`,
);
// The eye adapts: one pixel holds how bright the picture should be, and drifts to what the view asks for.
const eyes = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { ...HALF, depthBuffer: false }));
const eyeQuad = quad(
  { tScene: { value: joined.texture }, tLast: { value: null }, pace: { value: 1 }, night: U.night },
  `uniform sampler2D tScene,tLast;uniform float pace,night;
  void main(){
    float sum=0.,w=0.;
    for(int x=0;x<14;x++)for(int y=0;y<10;y++){
      vec2 uv=(vec2(float(x),float(y))+.5)/vec2(14.,10.);float k=1.-.6*length(uv-.5);
      sum+=log(max(dot(texture2D(tScene,uv).rgb,vec3(.2126,.7152,.0722)),.004))*k;w+=k;
    }
    float want=clamp(pow(mix(.24,.06,night)/exp(sum/w),.55),mix(.7,.85,night),mix(1.6,1.3,night));
    gl_FragColor=vec4(mix(texture2D(tLast,vec2(.5)).r,want,pace));
  }`,
);
const outQuad = quad(
  {
    tScene: { value: joined.texture },
    tEye: { value: null },
    night: U.night,
    wet: U.wet,
    under: U.under,
    time: U.time,
    ...shared,
    open: { value: 0 },
    focus: { value: 8 },
    ratio: { value: 1 },
  },
  `varying vec2 vUv;uniform sampler2D tScene,tEye;uniform float night,wet,under,time,open,focus,ratio;${DEPTH}
  float blur(float z){return min(.03,open*abs(z-focus)/(z*focus));}
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){
    vec2 uv=vUv;
    if(under>.5)uv+=vec2(sin(uv.y*9.+time*1.7),cos(uv.x*8.+time*1.3))*.0035*smoothstep(0.,.06,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
    else if(wet>0.)for(int i=0;i<2;i++){ // drops on the lens, that run down and dry up
      float n=i==0?5.:11.;vec2 g=vec2(uv.x*n*1.78,uv.y*n+time*(i==0?.22:.05)*(.4+h(vec2(floor(uv.x*n*1.78),7.)))),id=floor(g),q=fract(g)-.5;
      float k=h(id+float(i)*17.),r=.27*h(id+3.)*step(.45,h(id+9.))*smoothstep(1.-wet,1.05-wet,k+.05);vec2 o=(q-(vec2(h(id+1.),h(id+2.))-.5)*.4)*vec2(1.,.75);
      float d=length(o);if(d<r)uv-=o/r*pow(d/r,2.)*.045;}
    vec3 raw=texture2D(tScene,uv).rgb;
    if(open>0.){ // out of focus: gather from a disc, but what is sharp and nearer does not bleed into it
      float z0=zAt(uv),c0=blur(z0),w=1.;float a=h(gl_FragCoord.xy)*6.28;
      for(int i=0;i<56;i++){a+=2.39996;float r=sqrt((float(i)+.5)/56.)*.03;vec2 q=uv+vec2(cos(a)/ratio,sin(a))*r;float z=zAt(q),cz=z>z0?min(blur(z),c0*1.2):blur(z),k=smoothstep(r-.0015,r+.0015,cz);vec3 v=texture2D(tScene,q).rgb;k*=1.+2.*smoothstep(.8,3.,max(v.r,v.g));raw+=v*k;w+=k;}
      raw/=w;}
    vec3 c=raw*texture2D(tEye,vec2(.5)).r;float lum=dot(c,vec3(.2126,.7152,.0722));
    c=mix(vec3(lum),c,1.14);c*=mix(1.,smoothstep(-.12,.5,lum)*1.12,.45*(1.-night));  // richer, deeper shade
    c*=mix(mix(vec3(.94,.98,1.07),vec3(1.03,1.,.96),smoothstep(0.,.5,lum)),vec3(1.),night); // cool shade, warm light
    c*=1.-.22*dot(vUv-.5,vUv-.5);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
);
outQuad.material.toneMapped = true;

function resize() {
  const s = renderer.getDrawingBufferSize(new THREE.Vector2()),
    half = s.clone().divideScalar(2).ceil();
  main.setSize(s.x, s.y);
  joined.setSize(s.x, s.y);
  occlusion.setSize(half.x, half.y);
  bloom.setSize(half.x, half.y);
  aoQuad.material.uniforms.px.value.set(1 / half.x, 1 / half.y);
  joinQuad.material.uniforms.px.value.set(1 / half.x, 1 / half.y);
  aoQuad.material.uniforms.scale.value = camera.projectionMatrix.elements[5] / 2;
}
addEventListener('sized', resize);
resize();

/** Draws a frame; `dt` is the time since the last one, Infinity to let the eye adapt at once. */
export function draw(dt = Infinity) {
  mirror(effects.mirror);
  shared.near.value.set(camera.near, camera.far);
  renderer.setRenderTarget(main);
  renderer.render(scene, camera);
  mirrored();
  if (effects.ao) {
    renderer.setRenderTarget(occlusion);
    aoQuad.render(renderer);
  }
  joinQuad.material.uniforms.ao.value = +effects.ao;
  renderer.setRenderTarget(joined);
  joinQuad.render(renderer);
  if (effects.bloom) bloom.render(renderer, null, joined, 0, false);
  eyeQuad.material.uniforms.tLast.value = eyes[0].texture;
  eyeQuad.material.uniforms.pace.value = 1 - Math.exp(-dt * 1.4);
  renderer.setRenderTarget(eyes[1]);
  eyeQuad.render(renderer);
  eyes.reverse();
  const o = outQuad.material.uniforms;
  o.tEye.value = eyes[0].texture;
  o.open.value = lens.open;
  o.focus.value = lens.focus;
  o.ratio.value = camera.aspect;
  renderer.setRenderTarget(null);
  outQuad.render(renderer);
}
