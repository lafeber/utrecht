import { patch, std } from './patch.js';
export const water = patch(
  std({ color: 0x26382f }),
  [],
  `vec2 p=vL.xz;C=mix(vec3(.05,.085,.06),vec3(.085,.12,.08),fbm(p*.2));gR=.09;`,
);
{
  const base = water.onBeforeCompile;
  water.onBeforeCompile = s => {
    base(s);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `{vec2 p=vL.xz;float t=uTime*.35,e=.12;float a=fbm(p*.9+t)+.6*fbm(p*2.7-t*1.3),bx=fbm((p+vec2(e,0.))*.9+t)+.6*fbm((p+vec2(e,0.))*2.7-t*1.3),bz=fbm((p+vec2(0.,e))*.9+t)+.6*fbm((p+vec2(0.,e))*2.7-t*1.3);
  float f=1./(1.+length(vViewPosition)*.03);normal=normalize(mat3(viewMatrix)*normalize(vec3((a-bx)*1.1*f,1.,(a-bz)*1.1*f)));}`,
    );
  };
}
water.customProgramCacheKey = () => 'water';
