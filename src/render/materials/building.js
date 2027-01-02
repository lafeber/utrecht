import * as THREE from 'three';
import { U } from '../uniforms.js';
import { BRICKWORK, LAYOUT, LOOK, MIRROR } from './facade.js';
import { patch, std } from './patch.js';
const BLOCKS = `
// tuff: rough blocks that all weathered in their own way, some replaced by lighter stone
vec3 blocks(vec2 q,float px){
      float cr=.3,row=floor(q.y/cr),bl=.58+.2*h21(vec2(row,3.1));vec2 bx=vec2(q.x/bl+h21(vec2(row,7.7)),q.y/cr),id=floor(bx),fb=fract(bx);
      float far_=1.-smoothstep(.12,.4,px),h1_=h21(id+.5),h2_=h21(id.yx+19.3),zone=fbm(q*.16+5.),grime=fbm(vec2(q.x*.45,q.y*.13)+11.);
      vec3 tone=mix(vec3(.8,.71,.58),vec3(1.2,1.1,.9),h1_);tone=mix(tone,vec3(.52,.47,.42),step(.84,h2_+zone*.25-.1)*.8);tone=mix(tone,vec3(1.45,1.43,1.34),step(.9,fract(h1_*13.7)+(zone-.5)*.25)*.75);
      tone=mix(tone,vec3(1.2,.98,.7),step(.78,fract(h2_*7.3))*.5);vec3 C=mix(vec3(.93,.89,.82),tone,far_);
      float jt=max(smoothstep(.045+px/bl,.0,min(fb.x,1.-fb.x)*bl*1.6),smoothstep(.045+px/cr,.0,min(fb.y,1.-fb.y)*cr*3.));C*=1.-.32*jt*far_;
vec3 s=scan(3,q*.9+id*.37,.6);C*=mix(1.,dot(s,vec3(.4)),.8)*(.82+.36*vn(q*14.)*far_+.0);
      C*=mix(1.,.5,smoothstep(.45,.8,grime)*.75);C*=.86+.28*fbm(q*.7);
      return C;}
`;
// aP: wall width, eave height, building seed, style + 16 if people walk past it + 32 times its use (1 shop, 2 cafe, 3 office) + 128 for plaster
export const building = patch(
  std({ vertexColors: true, side: THREE.DoubleSide }),
  [
    ['vec2', 'aU'],
    ['vec4', 'aP'],
    ['vec4', 'aPq'],
    ['vec4', 'aPr'],
  ],
  `
    vec3 v_col=C;vec2 q=v_aU;float W=v_aP.x,H=v_aP.y,sd=v_aP.z,fw=floor(v_aP.w+.5),st=mod(fw,16.),dr=mod(floor(fw/16.),2.),use=mod(floor(fw/32.),4.),px=length(fwidth(q));
    if(st==7.){gBump=0.;gR=.55;gE+=vec3(1.,.72,.38)*uNight*.05*C;}
    else if(st==8.){ // dressed stone of mouldings and tracery: smooth, pale where rain washes it, sooty elsewhere
      vec3 s=scan(3,q*1.1+sd,.5);C*=mix(1.,dot(s,vec3(.4)),.5);gBump=.5;float soot=fbm(vec2(q.x*.5,q.y*.16)+3.);
      C*=mix(vec3(1.12,1.08,1.),vec3(.5,.47,.42),smoothstep(.38,.72,soot));C*=.84+.3*fbm(q*2.1);
      gE+=C*vec3(1.,.7,.36)*uNight*.3*exp(-max(q.y-20.,0.)*.006);}
    else if(st==6.){C*=blocks(q,px);gBump=1.1;
      gE+=C*vec3(1.,.7,.36)*uNight*.32*(.55+.45*fbm(q*vec2(.4,.1)))*exp(-max(q.y-20.,0.)*.006);}
    else if(st<9.){
      // which brick: rough hand-made ones on old houses, neat ones on later ones, plaster or paint on the light ones
      float light=max(step(.68,min(C.r,min(C.g,C.b))),step(128.,fw));vec3 N=normalize(cross(dFdx(vL),dFdy(vL)));vec2 at=q+vec2(floor(sd*97.)*.37,0.);
      // where the eye goes behind the wall: metres along and up it per metre of depth
      vec3 toF=(vec4(-vViewPosition,0.)*viewMatrix).xyz;vec3 Nw=N*(dot(N,toF)>0.?-1.:1.);vec3 Uw=normalize(vec3(Nw.z,0.,-Nw.x)+vec3(0.,0.,1e-5));
      vec2 k0=clamp(vec2(dot(toF,Uw),toF.y)/max(-dot(toF,Nw),1e-3),-6.,6.);
      if(st==3.){if(C.r>C.b*1.75){vec3 s=scan(1,at,1.);C*=mix(vec3(dot(s,vec3(.3,.6,.1))),s,.5)*(.8+.35*fbm(q*.2+sd*7.));gBump=1.3;}else{C*=blocks(at,px);gBump=1.1;}}
      else if(st==5.){vec3 s=scan(1,at,1.15);C*=mix(vec3(dot(s,vec3(.3,.6,.1))),s,.45);gBump=1.4;}
      else C=stoneOf(C,st,sd,light,at,k0,px);
      // weather: large blotches, rain streaks below the eaves, a dark foot, moss to the north
      C*=.84+.32*fbm(q*.55+sd*40.);float eav=H>.5?smoothstep(2.6,.0,H-q.y):0.;C*=1.-.3*eav*smoothstep(.35,.75,fbm(vec2(q.x*3.1+sd*20.,q.y*.25)));
      C*=mix(.66,1.,smoothstep(-.1,.9,q.y+.5*fbm(q*vec2(1.7,.6))-.25));C=mix(C,vec3(.1,.13,.06),smoothstep(1.6,.0,q.y)*smoothstep(.5,.7,fbm(q*2.3+sd*9.))*max(0.,-N.z)*.55);
      if(st==5.||st==3.&&H<.5){gE+=vec3(1.,.72,.38)*uNight*.13*exp(-q.y*.018);C*=.85+.25*fbm(q*vec2(.5,.12));}
      else if(st==3.){ // gothic: tall pointed openings and buttresses
        float n=max(1.,floor(W/4.2)),bw=W/n,x=(fract(q.x/bw)-.5)*bw,x0=x,tier=max(9.,H/max(1.,floor(H/19.))),y=mod(q.y,tier);
        float half_=bw*.27,sp=tier*.72,o=half_*sqrt(clamp(1.-pow(max(y-sp,0.)/(half_*1.9),2.),0.,1.));
        float in_=smoothstep(px,-px,abs(x)-o)*step(2.6,y)*step(2.,W);
        // the glass lies half a metre back; what shows beside it is the splay
        vec3 toF=(vec4(-vViewPosition,0.)*viewMatrix).xyz;vec3 Nw=N*(dot(N,toF)>0.?-1.:1.),Uw=normalize(vec3(Nw.z,0.,-Nw.x)+vec3(0.,0.,1e-5));
        vec2 k=clamp(vec2(dot(toF,Uw),toF.y)/max(-dot(toF,Nw),1e-3),-4.,4.)*.5*(1.-smoothstep(.05,.2,px));x+=k.x;y+=k.y;
        float o2=half_*sqrt(clamp(1.-pow(max(y-sp,0.)/(half_*1.9),2.),0.,1.)),splay=max(step(o2,abs(x)),step(y,2.6));
        float tr=smoothstep(.05,.09,abs(mod(x+half_/3.,half_*.667)-half_*.333))*smoothstep(.05,.1,abs(fract(y*.32)-.5));
        C=mix(C,mix(vec3(.4,.36,.3),vec3(.035,.045,.06),tr*(1.-splay))*mix(1.,.62,splay),in_);gR=mix(gR,.15,in_*tr*(1.-splay));gS*=1.-in_;
        C*=mix(.72,1.,smoothstep(.0,.35,abs(abs(x0)-bw*.5)));gE+=vec3(1.,.72,.38)*uNight*.13*(1.-in_)*exp(-q.y*.035);
      }else if(H>.5&&v_aPq.z>.1){
        Pane p=pane(q,W,H,fw,v_aPq,v_aPr);
        if(hole(p,cameraPosition+toF,vNo,v_aPr.w,uNear))discard;
        float mo=step(1.5,st),look=floor(mod(v_aPr.w,256.)+.5),bk=mod(look,4.);vec2 c=p.c,hs=p.hs,ce=p.ce;float shop=p.shop,door=p.door;
        // Depth without triangles: follow the line of sight into the wall, first to the frame, then to the glass, then into the room.
        vec2 k=k0*(1.-smoothstep(.02,.07,px));float deep=deepOf(st,shop,door),ok=p.ok;
        vec2 d0=abs(c-ce)-hs;float win=smoothstep(px,-px,max(d0.x,d0.y))*ok;
        // lintel and sill, on the face of the wall: bricks on end above old windows, white surrounds on plaster
        float lint=smoothstep(px,-px,max(abs(c.x)-hs.x-.1,abs(c.y-ce.y-hs.y-.11)-.11))*ok*(1.-mo)*(1.-shop);float sill=smoothstep(px,-px,max(abs(c.x)-hs.x-.06,abs(c.y-ce.y+hs.y+.045)-.045))*ok*(1.-door)*(1.-shop);
        if(lint>.01){if(light>.5)C=mix(C,C*1.08,lint);else{vec2 ga=gS;float gr=gR;vec3 s=scan(st<.5?20:8,vec2(c.y-ce.y-hs.y,c.x+.03),1.);vec3 lc=v_col*mix(vec3(dot(s,vec3(.3,.6,.1))),s,.75)*.86;
          // they fan out from the middle, with pale joints between them
          float up=c.y-ce.y-hs.y,f=(c.x-c.x/max(hs.x,.1)*up*.34)/.068,j=abs(fract(f)-.5)*.068;lc=v_col*(.62+.5*h21(vec2(floor(f),sd*77.)))*mix(vec3(1.),s,.25);
          lc=mix(lc,vec3(.42,.4,.36),smoothstep(.029-px,.029+px,j)*.55*(1.-smoothstep(.008,.02,px)));
          if(st<.5&&fract(sd*41.)>.72)lc=mix(lc,vec3(.45,.43,.38),step(abs(c.x),.1)+step(hs.x-.1,abs(c.x)));C=mix(C,lc,lint);gR=mix(gr,gR,lint);gS=mix(ga,vec2(gS.y,gS.x),lint);}}
        C=mix(C,mix(vec3(.3,.31,.33),vec3(.42,.41,.38),step(.5,fract(sd*19.))),sill);
        vec3 brickC=C;vec2 cf=c+k*deep;vec2 d=abs(cf-ce)-hs;float e=max(d.x,d.y),fr=.085;
        float side_=smoothstep(-px,px,e)*win;                       // looks at the side of the opening
        float gl=smoothstep(px,-px,e+fr);vec2 cg=c+k*(deep+.05);   // the glass lies a little behind its frame
        float tl=door*step(ce.y+hs.y-.42,cf.y); // light above the door
        float bar=shop>.5&&door<.5?max(smoothstep(.05+px,.02,abs(cf.y-ce.y-hs.y*.6)),smoothstep(-hs.y+.45+px,-hs.y+.43,cf.y-ce.y)):door>.5?smoothstep(.045+px,.03,abs(cf.y-ce.y-hs.y+.42)):bars(cf-ce,hs-.08,st,bk,.05,px);
        vec3 fc=paint(mod(floor(look/4.),8.)),dc=paint(floor(look/32.));if(shop>.5)fc=mix(dc,fc,step(.6,fract(sd*21.)));
        float hr=h21(p.cell+sd*91.),lit=step(shop>.5?.25:.58,h21(p.cell*1.7+sd*57.)),seen=1.-smoothstep(.03,.09,px);
        vec3 room=vec3(.05,.055,.06);if(win>.01&&gl>.01&&seen>0.)room=mix(room,roomAt(cg,k,p,sd,use,hr),seen);
        vec2 pc=abs(vec2(abs(cf.x)-.2,abs(cf.y-ce.y+.2)-.5))-vec2(.13,.36);float pe=max(pc.x,pc.y);
        vec3 leafC=dc*(1.-.45*smoothstep(.035+px,.0,abs(pe))*step(px,.06))*(1.+.12*step(pe,0.));
        leafC=mix(leafC,vec3(.5,.38,.12),step(length(cf-vec2(ce.x+hs.x-.2,1.02)),.035)); // knob
        float isDoor=door*(1.-tl);vec3 inn=isDoor>.5?leafC:room*.3;vec3 V=mix(fc,mix(inn,fc,bar),gl);
        // the sides of the opening are plastered or brick, and lie in the shade of the wall
        vec3 sideC=brickC*.8*(cf.y>ce.y+hs.y?.45:.75);V=mix(V,sideC,side_);
        V*=mix(1.,mix(.62,1.,smoothstep(0.,deep*1.4,ce.y+hs.y-c.y)),seen*(1.-side_));
        C=mix(C,V,win);gS*=1.-max(win,sill);
        float glass=win*gl*(1.-bar)*(1.-side_)*(1.-isDoor);gR=mix(mix(gR,.55,win),.06,glass);
        if(glass>.01){vec3 dir=normalize(toF);float F=shiny(dir,Nw)*glass;C*=1.-F;gE+=across(dir,Nw,sd)*F*.8;}
        gE+=lampOf(p.cell,sd)*(.12+room*1.5)*lit*glass*smoothstep(.15,1.,uNight)*1.15;
        if(shop>.5)gE+=vec3(1.,.9,.75)*room*glass*.16*(1.-uNight);
        C=mix(C,paint(mod(floor(look/4.),8.))*.9,smoothstep(px,-px,abs(q.y-H+.1)-.1)*(1.-mo)); // gutter board
      }
    }else if(st==10.){float g=min(C.r,min(C.g,C.b))/max(C.r,.01);vec3 s=g>.75?(fract(sd*31.)<.5?scan(24,q,1.):scan(6,q,1.)):scan(5,q,.62);C*=mix(vec3(dot(s,vec3(.3,.6,.1))),s,.7);gBump=1.4;C*=.78+.44*fbm(q*.8+sd*9.);C=mix(C,vec3(.13,.15,.06),smoothstep(.55,.75,fbm(q*1.3+sd*20.))*.45);}
    else if(st==12.){C*=scan(6,q,1.2)*(.85+.3*vn(q*vec2(1.6,.4)));}
    else{C*=mix(vec3(1.),scan(7,q,.6),.6)*(.75+.5*fbm(q*.35));gR=.9;}`,
  { scans: true, lib: BLOCKS + LAYOUT + LOOK + BRICKWORK + MIRROR, head: 'varying vec3 vNo;', vertex: 'vNo=normal;' },
);

/** What throws the shadow of a wall: the wall, with holes where real windows stand in it. */
export const buildingDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
buildingDepth.onBeforeCompile = s => {
  s.uniforms.uNear = U.near;
  const names = [
    ['vec2', 'aU'],
    ['vec4', 'aP'],
    ['vec4', 'aPq'],
    ['vec4', 'aPr'],
  ];
  s.vertexShader = s.vertexShader
    .replace(
      '#include <common>',
      `#include <common>\n${names.map(([t, n]) => `attribute ${t} ${n};${t == 'vec4' ? 'flat ' : ''}varying ${t} v_${n};`).join('')}varying vec3 vNo,vAt;`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${names.map(([, n]) => `v_${n}=${n};`).join('')}vNo=normal;vAt=(modelMatrix*vec4(position,1.)).xyz;`,
    );
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>\n${names.map(([t, n]) => `${t == 'vec4' ? 'flat ' : ''}varying ${t} v_${n};`).join('')}varying vec3 vNo,vAt;uniform vec4 uNear;${LAYOUT}`,
    )
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float fw_=floor(v_aP.w+.5);if(mod(fw_,16.)<2.5&&v_aPq.z>.1&&v_aPr.w>255.5&&distance(vAt,uNear.xyz)<uNear.w+4.){if(hole(pane(v_aU,v_aP.x,v_aP.y,fw_,v_aPq,v_aPr),vAt,vNo,v_aPr.w,uNear))discard;}`,
    );
};
