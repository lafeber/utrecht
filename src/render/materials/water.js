import * as THREE from 'three';
import { U } from '../uniforms.js';
import { patch, std } from './patch.js';

const UNIFORMS = `uniform sampler2D waves,mirror,photo;uniform float uIce;uniform vec4 uWindow;uniform mat4 mirrorM;uniform float mirrorOn;uniform vec2 photoK;uniform vec3 skyTop,skyHor;`;
const HEAD = `varying vec3 vW;uniform sampler2D waves;uniform vec4 uWindow;`;

const COLOUR = `vec2 p=vW.xz;C=vec3(.052,.06,.034)*(.75+.5*fbm(p*.2));gR=.07;`;
const surface = near => `{
  vec2 p=vW.xz;vec3 toEye=normalize(cameraPosition-vW);float ds=length(cameraPosition-vW),fade=1./(1.+ds*.035);
  // small ripples; gusts of wind roughen some places and leave others smooth
  float gust=.35+1.1*smoothstep(.3,.7,fbm(p*.045+uTime*.03)),e=.09,t=uTime;vec2 g=vec2(0.);
  for(int i=0;i<3;i++){float s=i==0?1.3:i==1?3.4:7.9,a=i==0?.030:i==1?.0125:.0042;vec2 q=p*s+vec2(t*(.5+.3*float(i)),-t*(.35+.25*float(i)))*(i==1?-1.:1.);
    float o=vn(q);g+=a*s*vec2(vn(q+vec2(e*s,0.))-o,vn(q+vec2(0.,e*s))-o)/(e*s);}
  g*=gust*fade;float foam=0.,weed=0.,shore=9.;
  ${
    near
      ? `vec2 uv=(p-uWindow.xy)/uWindow.z;float c=1./256.;vec4 w=texture2D(waves,uv);if(w.a<.5)discard;
  float cell=uWindow.z/256.;g+=vec2(texture2D(waves,uv+vec2(c,0.)).r-texture2D(waves,uv-vec2(c,0.)).r,texture2D(waves,uv+vec2(0.,c)).r-texture2D(waves,uv-vec2(0.,c)).r)/(2.*cell);
  foam=w.g;shore=w.b;`
      : `vec2 uv=(p-uWindow.xy)/uWindow.z;if(uWindow.w>.5&&abs(vW.y-uLevel)<.6&&uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.)discard;`
  }
  if(uRain>.02&&ds<26.&&uIce<.5)for(int i=0;i<4;i++){ // rings where drops fall
    vec2 q=p*(1.9+float(i)*.5)+float(i)*13.7,c=floor(q),f=fract(q)-.5;float a=h21(c+float(i)*3.),t=fract(uTime*(.9+.3*a)+a*9.);f-=(vec2(h21(c+3.),h21(c+5.))-.5)*.5;
    float d=length(f);g+=f/max(d,.01)*exp(-pow((d-t*.45)*17.,2.))*(1.-t)*step(a,uRain)*.5*fade*smoothstep(26.,12.,ds);}
  if(uIce>.5)g*=.06;
  vec3 N=normalize(vec3(-g.x,1.,-g.y));
  if(uUnder>.5){
    // from below: a bright window straight up, and a mirror of the murk around it
    float up=dot(-toEye,N),win=smoothstep(.62,.72,up);vec3 d=normalize(vec3(-toEye.x*1.33,max(up,.05),-toEye.z*1.33));
    diffuseColor=vec4(0.,0.,0.,1.);roughnessFactor=1.;gE=mix(uMurk*1.1,skyAt(normalize(d+vec3(g.x,0.,g.y)))*vec3(.62,.75,.5),win);
  }else{
    float F=.02+.98*pow(1.-max(dot(N,toEye),0.),5.);vec3 R=reflect(-toEye,N);R.y=abs(R.y);
    float px=length(fwidth(p));
    // duckweed in quiet corners, and leaves that drift along
    weed=smoothstep(.63,.69,fbm(p*.42+7.)*.8+fbm(p*2.7)*.25+.1*smoothstep(1.6,.4,shore))*smoothstep(1.9,1.,shore+.5*vn(p*3.1));float wn=vn(p*37.+g*3.)*.6+vn(p*83.)*.4;weed*=smoothstep(.2,.42,wn+.25*weed);
    vec2 lp=p*1.15+vec2(t*.012,t*.007),lc=floor(lp);float lh=h21(lc);vec2 lo=lp-lc-.5-vec2(h21(lc+3.)-.5,h21(lc+5.)-.5)*.6;float la=lh*60.;
    lo=mat2(cos(la),-sin(la),sin(la),cos(la))*lo;float leafy=step(.9,lh)*smoothstep(1.,.75,length(lo/vec2(.062,.034)))*step(px,.04);
    vec3 sky=skyAt(R),refl;
    vec4 m=mirrorM*vec4(vW.x+N.x*min(ds,40.)*.75,uLevel,vW.z+N.z*min(ds,40.)*.75,1.);
    vec4 m0=mirrorM*vec4(vW.x,uLevel,vW.z,1.);
    // without a mirror: the sky, and a dark band where houses would stand
    refl=mix(vec3(.16,.11,.085)*(skyHor*.8+.2*uSunC*(1.-uNight)),sky,smoothstep(.16,.5,R.y+.1*vn(p*.13)));
    if(mirrorOn>.5&&m0.w>0.&&abs(vW.y-uLevel)<.6)refl=texture2D(mirror,clamp(m.xy/m.w,.002,.998)).rgb;
    foam*=smoothstep(.25,.75,vn(p*9.+g*6.)*.6+vn(p*23.)*.4+foam*.55-.2);
    float cover=max(max(weed,leafy),foam);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.078,.022)*(.55+.9*wn),weed);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.3,.19,.04),vec3(.22,.08,.03),h21(lc+9.)),leafy);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.66,.6),foam);roughnessFactor=mix(roughnessFactor,.8,cover);
    if(uIce>.5){ // black ice with white cracks, scratches of skates and a little snow along the edges
      float a=fbm(p*.5),l=1e3;for(int i=0;i<2;i++){vec2 q=p*(i==0?.45:1.3)+fbm(p*.9+float(i)*7.)*1.4,c=floor(q),f=fract(q);float d1=9.,d2=9.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){vec2 o=vec2(float(x),float(y)),r=o+vec2(h21(c+o),h21(c+o+5.))-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;}else d2=min(d2,d);}l=min(l,(sqrt(d2)-sqrt(d1))*(i==0?1.:2.2));}
      float crack=smoothstep(.035,.0,l),skate=smoothstep(.86,.95,vn(vec2(dot(p,vec2(.8,.6))*.5,dot(p,vec2(-.6,.8))*23.)))*.5+smoothstep(.88,.96,vn(vec2(dot(p,vec2(.3,-.95))*.45,dot(p,vec2(.95,.3))*27.)))*.4,sn=smoothstep(.5,.62,a+.25*smoothstep(1.5,.2,shore));
      cover=clamp(.35+.5*crack+.4*skate+sn,0.,1.);diffuseColor.rgb=mix(vec3(.06,.085,.09)+vec3(.35,.42,.45)*(crack*.7+skate*.45),vec3(.72,.77,.83),sn);roughnessFactor=mix(.13,.75,sn);}
    diffuseColor.a=mix(mix(.62,1.,clamp(F*1.6+ds*.02,0.,1.)),1.,cover);
    gE=refl*F*(1.-cover)/diffuseColor.a;
  }
  normal=normalize((viewMatrix*vec4(N,0.)).xyz)*(uUnder>.5?-1.:1.);
}`;
const SKY = `vec3 skyAt(vec3 n){if(photoK.x>0.){float v=acos(clamp(n.y,-1.,1.))/3.14159265;vec3 c=textureLod(photo,vec2(atan(n.x,-n.z)/6.2831853+photoK.y,1.-min(v,.497)/.53),0.).rgb;c*=c*photoK.x;return mix(skyHor,mix(c,dot(c,vec3(.33))*vec3(.62,.9,1.7),smoothstep(.85,1.,uNight)*.8),smoothstep(-.01,.13,n.y));}
  return mix(skyHor,skyTop,pow(max(n.y,0.),.5));}`;

function make(near) {
  const m = patch(std({ side: THREE.DoubleSide, transparent: true }), [], COLOUR, {
    wet: false,
    snow: false,
    // the vertex shader needs the waves too; there the shared declarations come first
    head: HEAD,
    vertex: near
      ? // the same sum as ambient() in src/water/index.js
        `vW=(modelMatrix*vec4(transformed,1.)).xyz;{vec2 q=(vW.xz-uWindow.xy)/uWindow.z;vec2 e=min(q,1.-q);float k=smoothstep(0.,.06,min(e.x,e.y))*(1.-uIce);
        float t=uTime;vec2 p=vW.xz;transformed.y+=k*(texture2D(waves,q).r+.011*sin(1.7*p.x+.9*p.y+1.9*t)+.008*sin(-1.1*p.x+2.3*p.y+2.4*t+1.)+.006*sin(3.1*p.x-1.9*p.y+3.1*t+2.));vW.y=uLevel+transformed.y;}`
      : 'vW=(modelMatrix*vec4(transformed,1.)).xyz;',
    bend: surface(near),
  });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    base(s);
    Object.assign(s.uniforms, {
      waves: U.waves,
      uWindow: U.window,
      mirror: U.mirror,
      mirrorM: U.mirrorM,
      mirrorOn: U.mirrorOn,
      photo: U.photo,
      photoK: U.photoK,
      skyTop: U.top,
      skyHor: U.hor,
      uIce: U.ice,
    });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uLevel,uIce;');
    s.fragmentShader = s.fragmentShader
      .replace(HEAD, `varying vec3 vW;${UNIFORMS}${SKY}`)
      // the sky is reflected above already
      .replace(
        '#include <lights_fragment_end>',
        '#include <lights_fragment_end>\nreflectedLight.indirectSpecular=vec3(0.);',
      );
  };
  m.customProgramCacheKey = () => `water ${near}`;
  return m;
}
export const water = make(false);
/** For the square of live waves around the player. */
export const waterNear = make(true);
