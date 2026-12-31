import * as THREE from 'three';
import { patch, std } from './patch.js';
// aP: wall width, eave height, building seed, style
export const building = patch(
  std({ vertexColors: true, side: THREE.DoubleSide }),
  [
    ['vec2', 'aU'],
    ['vec4', 'aP'],
  ],
  `
    vec2 q=v_aU;float W=v_aP.x,H=v_aP.y,sd=v_aP.z,st=floor(v_aP.w+.5),dr=step(.1,fract(v_aP.w)),px=length(fwidth(q));
    if(st<9.){
      // which brick: rough hand-made ones on old houses, neat ones on later ones, plaster on the light ones
      float light=step(.68,min(C.r,min(C.g,C.b))),pick=fract(sd*53.7);vec3 N=normalize(cross(dFdx(vL),dFdy(vL)));vec2 at=q+vec2(floor(sd*97.)*.37,0.);
      if(st==3.){C*=scan(4,at,.7);gBump=1.2;}
      else if(light>.5){vec3 s=scan(3,at,1.7);C*=mix(1.,dot(s,vec3(.333)),.45);gBump=.6;}
      else{vec3 s=st<.5?(pick<.55?scan(1,at,1.):scan(0,at,1.)):st<1.5?(pick<.6?scan(8,at,1.):scan(0,at,1.)):(pick<.5?scan(2,at,.28):scan(8,at,1.));
        C*=mix(vec3(dot(s,vec3(.3,.6,.1))),s,.75);gBump=1.3;}
      // weather: large blotches, rain streaks below the eaves, a dark foot, moss to the north
      C*=.84+.32*fbm(q*.55+sd*40.);float eav=H>.5?smoothstep(2.6,.0,H-q.y):0.;C*=1.-.3*eav*smoothstep(.35,.75,fbm(vec2(q.x*3.1+sd*20.,q.y*.25)));
      C*=mix(.66,1.,smoothstep(-.1,.9,q.y+.5*fbm(q*vec2(1.7,.6))-.25));C=mix(C,vec3(.1,.13,.06),smoothstep(1.6,.0,q.y)*smoothstep(.5,.7,fbm(q*2.3+sd*9.))*max(0.,-N.z)*.55);
      if(st==3.){ // gothic: tall pointed openings and buttresses
        float n=max(1.,floor(W/4.2)),bw=W/n,x=(fract(q.x/bw)-.5)*bw,tier=max(9.,H/max(1.,floor(H/19.))),y=mod(q.y,tier);
        float half_=bw*.27,sp=tier*.72,o=half_*sqrt(clamp(1.-pow(max(y-sp,0.)/(half_*1.9),2.),0.,1.));
        float in_=smoothstep(px,-px,abs(x)-o)*step(2.6,y)*step(.5,H)*step(2.,W);
        float tr=smoothstep(.05,.09,abs(mod(x+half_/3.,half_*.667)-half_*.333))*smoothstep(.05,.1,abs(fract(y*.32)-.5));
        C=mix(C,mix(vec3(.4,.36,.3),vec3(.035,.045,.06),tr),in_);gR=mix(gR,.25,in_*tr);gS*=1.-in_;
        C*=mix(.72,1.,smoothstep(.0,.35,abs(abs(x)-bw*.5)));gE+=vec3(1.,.72,.38)*uNight*.13*(1.-in_)*exp(-q.y*.035);
      }else if(H>.5){
        float mo=step(1.5,st),bwT=mix(mix(1.55,2.1,step(.5,st)),2.7,mo),n=max(1.,floor(W/bwT)),bw=W/n,fl=max(1.,floor(H/mix(3.25,2.95,step(.5,st))+.25)),fh=H/fl;
        vec2 cell=vec2(floor(q.x/bw),floor(q.y/fh));vec2 c=vec2((fract(q.x/bw)-.5)*bw,q.y-cell.y*fh);
        float g=1.-step(.5,cell.y),shop=g*dr*step(.6,fract(sd*31.7));float door=g*dr*step(abs(cell.x-floor(fract(sd*17.3)*n)),.1);
        vec2 hs=vec2(min(mix(.5,.95,mo),bw*.36),min(fh*mix(.31,.27,mo),mix(.95,.8,mo))),ce=vec2(0.,fh*.54);
        if(shop>.5){hs=vec2(bw*.45,fh*.38);ce.y=fh*.44;}
        if(door>.5){hs=vec2(.52,min(1.22,fh*.42));ce.y=hs.y+.05;}
        vec2 d=abs(c-ce)-hs;float e=max(d.x,d.y);float fr=.085;
        float ok=step(q.y,H-.05)*step(-.1,q.y);
        float win=smoothstep(px,-px,e)*ok,gl=smoothstep(px,-px,e+fr)*ok;
        float bar=st<.5?max(smoothstep(.035+px,.02,abs(c.x)),smoothstep(.035+px,.02,abs(c.y-ce.y-hs.y*.3))):smoothstep(.04+px,.02,abs(c.x-hs.x*.3));
        float tl=door*step(ce.y+hs.y-.42,c.y); // light above the door
        if(door+shop>.5)bar=shop>.5&&door<.5?smoothstep(.05+px,.02,abs(c.y-ce.y-hs.y*.6)):door*smoothstep(.045+px,.03,abs(c.y-ce.y-hs.y+.42));
        // lintel and sill
        float lint=smoothstep(px,-px,max(abs(c.x)-hs.x-.1,abs(c.y-ce.y-hs.y-.09)-.09))*ok*(1.-mo);float sill=smoothstep(px,-px,max(abs(c.x)-hs.x-.08,abs(c.y-ce.y+hs.y+.05)-.05))*ok*(1.-door);
        C=mix(C,C*.72,lint);C=mix(C,vec3(.55,.54,.5),sill);gS*=1.-max(win,sill);gR=mix(gR,.55,win);
        vec3 fc=mix(vec3(.82,.81,.76),vec3(.2,.21,.22),step(.55,fract(sd*9.1))*mo);
        vec3 dc=mix(vec3(.05,.14,.1),mix(vec3(.28,.05,.05),vec3(.06,.1,.2),step(.5,fract(sd*5.9))),step(.4,fract(sd*3.7)));
        C=mix(C,fc,win);
        float cu=smoothstep(hs.x*.55,hs.x*.6,abs(c.x))*step(.5,h21(cell+sd*91.))*(1.-shop);
        vec3 glass=mix(vec3(.05,.06,.075),vec3(.5,.48,.43)*.6,cu)*(.7+.5*smoothstep(ce.y+hs.y,ce.y-hs.y,c.y));
        vec2 pc=abs(vec2(abs(c.x)-.2,abs(c.y-ce.y+.2)-.5))-vec2(.13,.36);float pe=max(pc.x,pc.y);
        vec3 leafC=dc*(1.-.45*smoothstep(.035+px,.0,abs(pe))*step(px,.06))*(1.+.12*step(pe,0.));vec3 inn=door>.5&&tl<.5?leafC:glass;C=mix(C,mix(inn,fc,bar),gl);
        float lit=step(shop>.5?.35:.58,h21(cell*1.7+sd*57.))*(1.-door*(1.-tl));gR=mix(gR,door>.5&&tl<.5?.5:.12,gl*(1.-bar));
        gE+=mix(vec3(1.,.62,.28),vec3(1.,.83,.6),h21(cell+sd))*lit*gl*(1.-bar)*smoothstep(.15,1.,uNight)*(.55+.6*vn(q*2.+sd*30.));
        C=mix(C,fc*.9,smoothstep(px,-px,abs(q.y-H+.1)-.1)*(1.-mo)); // gutter board
      }
    }else if(st==10.){float g=min(C.r,min(C.g,C.b))/max(C.r,.01);vec3 s=g>.75?scan(6,q,1.):scan(5,q,.62);C*=mix(vec3(dot(s,vec3(.3,.6,.1))),s,.7);gBump=1.4;C*=.78+.44*fbm(q*.8+sd*9.);C=mix(C,vec3(.13,.15,.06),smoothstep(.55,.75,fbm(q*1.3+sd*20.))*.45);}
    else if(st==12.){C*=scan(6,q,1.2)*(.85+.3*vn(q*vec2(1.6,.4)));}
    else{C*=mix(vec3(1.),scan(7,q,.6),.6)*(.75+.5*fbm(q*.35));gR=.9;}`,
  { scans: true },
);
