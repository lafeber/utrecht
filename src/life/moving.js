// Things with parts that turn or swing: wheels, pedals, legs of a dog, wings. The graphics card moves them, so a hundred
// bicycles are one draw call. Every point knows what it turns around:
// aW = [kind, pivot y, pivot z, amount]; kind 0 stays, 1 rolls along x by the spin, 2 swings along x, 3 flaps along z,
// 4 turns with the handlebar around an axis that leans back.
import * as THREE from 'three';
import { scene } from '../render/engine.js';
import { patch, std } from '../render/materials/patch.js';

export function parts(g, kind = 0, y = 0, z = 0, amount = 1) {
  const n = g.attributes.position.count,
    w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) w.set([kind, y, z, amount], i * 4);
  g.setAttribute('aW', new THREE.BufferAttribute(w, 4));
  return g;
}
/** A part that both rolls and steers: the front wheel. */
const MOVE = `attribute vec4 aW,aS;attribute vec2 aH;
void rx(inout vec3 p,inout vec3 n,vec2 o,float a){float c=cos(a),s=sin(a);p.yz-=o;p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c)+o;n.yz=vec2(n.y*c-n.z*s,n.y*s+n.z*c);}
void steer(inout vec3 p,inout vec3 n,float a){vec3 k=normalize(vec3(0.,1.,.3)),o=vec3(0.,.36,-.56);float c=cos(a),s=sin(a);p-=o;p=p*c+cross(k,p)*s+k*dot(k,p)*(1.-c)+o;n=n*c+cross(k,n)*s+k*dot(k,n)*(1.-c);}
void move(inout vec3 p,inout vec3 n){int k=int(aW.x+.5);
  if(aH.y<.5&&aW.x>9.){p=vec3(0.,.3,0.);return;}if(k>9)k-=10;
  if(k==1||k==5)rx(p,n,aW.yz,-aS.x*aW.w);if(k==4||k==5)steer(p,n,aS.y);
  if(k==2)rx(p,n,aW.yz,aS.z*sin(aS.x+aW.w));
  if(k==3){float a=aS.z*aW.w*sign(p.x),c=cos(a),s=sin(a);p.y-=aW.y;p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c);p.y+=aW.y;n.xy=vec2(n.x*c-n.y*s,n.x*s+n.y*c);}}`;
function moved(m) {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base?.call(m, s, r);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${MOVE}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal,bent=position;move(bent,objectNormal);')
      .replace(
        '#include <begin_vertex>',
        m.isMeshDepthMaterial
          ? 'vec3 transformed=position,bn=normal;move(transformed,bn);'
          : '#include <begin_vertex>\ntransformed=bent;',
      );
  };
  return m;
}
/** Paint marked as pure magenta gets a colour of its own for each one; what is in aH, packed as 0xrrggbb. */
const mat = moved(
    patch(
      std({ vertexColors: true, roughness: 0.55 }),
      [],
      `if(C.r>.9&&C.b>.9&&C.g<.1){C=vPaint;gR=.35;}else if(C.r>.55)gR=.3;if(C.r>.95&&C.g>.95&&C.b<.5)gE=vec3(1.,.8,.4)*uNight*6.;`,
      {
        snow: false,
        head: 'varying vec3 vPaint;',
        vertex: 'vPaint=pow(vec3(floor(aH.x/65536.),floor(mod(aH.x,65536.)/256.),mod(aH.x,256.))/255.,vec3(2.2));',
      },
    ),
  ),
  shade = moved(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
mat.customProgramCacheKey = () => 'moving';
shade.customProgramCacheKey = () => 'moving-shade';
export const PAINT = 0xff00ff,
  LAMP = 0xffff66;

export function herd(geometry, n) {
  const g = geometry,
    I = new THREE.InstancedMesh(g, mat, n),
    S = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4),
    H = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
  g.setAttribute('aS', S);
  g.setAttribute('aH', H);
  I.customDepthMaterial = shade;
  I.castShadow = I.receiveShadow = true;
  I.frustumCulled = false;
  I.count = 0;
  scene.add(I);
  return {
    mesh: I,
    clear: () => (I.count = 0),
    /** spin: how far it has rolled; turn: of the handlebar; swing: of legs or wings; extra: shows the optional part. */
    put(matrix, { spin = 0, turn = 0, swing = 0, paint = 0x222222, extra = 0 } = {}) {
      if (I.count >= n) return;
      const i = I.count++;
      I.setMatrixAt(i, matrix);
      S.setXYZW(i, spin, turn, swing, 0);
      H.setXY(i, paint, extra);
    },
    finish() {
      I.visible = I.count > 0;
      I.instanceMatrix.needsUpdate = S.needsUpdate = H.needsUpdate = true;
    },
  };
}
