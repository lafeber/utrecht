import * as THREE from 'three';
import { NET, patch, std } from './patch.js';
// aU: along the wall and up from its foot. aP: type, height, seed.
// Types: 0 quay in the water, 1 cellars on the wharf, 2 brick, 3 side of a bridge, 4 vault, 5 railing, 6 passage
export const wall = patch(
  std({ side: THREE.DoubleSide }),
  [
    ['vec2', 'aU'],
    ['vec3', 'aP'],
  ],
  `vec2 q=v_aU;float ty=floor(v_aP.x+.5),H=v_aP.y,sd=v_aP.z,px=length(fwidth(q));
  if(ty==5.){ // railing: a rail, a bar and posts
    float post=smoothstep(.03+px,.02,abs(fract(q.x/2.+.5)-.5)*2.),bar=smoothstep(.012+px*.5,.006,abs(fract(q.x/.14)-.5)*.14);
    float rail=max(smoothstep(.028+px,.02,abs(q.y-.98)),smoothstep(.02+px,.012,abs(q.y-.14)));
    if(max(max(post,rail),bar*(1.-smoothstep(.02,.06,px)))<.5&&(px<.05||q.y<.9))discard;C=vec3(.055,.075,.065);gR=.45;
  }else{
    vec3 red=mix(vec3(.3,.165,.12),vec3(.34,.225,.165),step(.5,fract(sd*7.3)));vec3 s=ty==0.||ty==3.||fract(sd*3.1)>.5?scan(1,q,1.):scan(0,q,1.);
    C=red*mix(vec3(dot(s,vec3(.3,.6,.1))),s,.75);gBump=1.4;
    C*=.7+.55*fbm(vL.xz*.6+vL.y*.7);C=mix(C,vec3(.42,.38,.33),smoothstep(.55,.75,fbm(q*.4+sd*30.))*.35);
    if(ty==0.||ty==3.){ // wet foot with algae, stone coping
      C=mix(C,vec3(.07,.1,.045),smoothstep(.75,.05,q.y+.25*fbm(vL.xz*2.))*.85);gR=mix(gR,.35,smoothstep(.35,.0,q.y));
      if(ty==0.&&H>.3&&q.y>H-.16)C=vec3(.44,.43,.4)*(.75+.4*fbm(vL.xz*3.));
      if(ty==3.&&q.y>H-.22)C=vec3(.5,.48,.44)*(.75+.4*fbm(vL.xz*3.));
    }
    if(ty==1.){ // arched cellar doors and windows
      float bw=4.6+fract(sd*13.)*1.2,k=floor(q.x/bw),x=(fract(q.x/bw)-.5)*bw,h=h21(vec2(k,sd*99.));
      float ha=h<.45?.78:h<.8?1.15:.6,sp=min(1.55,H-.9),o=ha*sqrt(max(0.,1.-pow(max(q.y-sp,0.)/(ha*.75),2.)));
      float e=abs(x)-o,in_=smoothstep(px,-px,e)*step(q.y,sp+ha*.75)*step(h>.8?.9:.02,q.y);
      float ring=smoothstep(.2+px,.2-px,e)*(1.-in_)*step(q.y,sp+ha*.75+.22);
      C=mix(C,vec3(.33,.17,.12)*(.8+.4*step(.5,fract(atan(q.y-sp,x)*9.))),ring*.8);
      vec3 door=mix(vec3(.05,.12,.09),mix(vec3(.22,.06,.05),vec3(.1,.08,.06),step(.5,fract(h*17.))),step(.35,fract(h*7.)));
      door*=.75+.35*smoothstep(.02,.05,abs(fract(q.x/.16)-.5)*.16);
      float gl=max(step(.8,h),step(sp-.1,q.y))*step(.06,abs(x))*step(.05,abs(fract(q.y/.45)-.5)*.45);
      vec3 inn=mix(door,vec3(.04,.045,.05),gl);C=mix(C,inn,in_);gS*=1.-in_;gR=mix(gR,.2,in_*gl);
      gE+=vec3(1.,.6,.27)*in_*gl*step(.35,fract(h*31.))*smoothstep(.15,1.,uNight)*.8;
      if(q.y>H-.18)C=vec3(.44,.43,.4)*(.75+.4*fbm(vL.xz*3.));
    }
    if(ty==4.)C*=.62;
    if(ty==6.)C=mix(vec3(.5,.45,.38),C,.25)*(.7+.4*fbm(q*.8));
    // what the water does: a line of scum where it touches, and sunlight thrown up from it, most of all below bridges
    float up=vL.y-uLevel;
    if(up>-1.5&&up<5.){
      C=mix(C,vec3(.42,.45,.36),smoothstep(.035,.0,abs(up-.012*sin(q.x*2.1+uTime*2.)))*smoothstep(.3,.6,vn(vec2(q.x*7.+uTime*.2,uTime*.3)))*.6);
      vec2 cp=ty==4.?vL.xz*1.6:vec2(q.x*2.1,up*2.6);
      gE+=C*uSunC*net(cp,uTime*.9)*(ty==4.?1.5:.32*smoothstep(1.7,.1,up))*smoothstep(-1.2,.0,up)*(1.-uNight)*smoothstep(.12,.03,px);
    }
  }`,
  { scans: true, wet: true, head: NET },
);
