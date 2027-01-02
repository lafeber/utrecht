// What the real windows and doors near the player are made of. The models are in props/joinery.js.
import * as THREE from 'three';
import { BRICKWORK, LAYOUT, LOOK, MIRROR } from './facade.js';
import { patch, std } from './patch.js';

// aPa: half size of the opening, its middle above the floor, width of a bay. aPb: height of the storey, cell, style word.
// aPc: look + 1024 for a shop or 2048 for a door, seed of the building, the middle of the window along the front and above the street.
const FIT = `transformed=vec3(position.xy+aAnc*aPa.xy,position.z);if(aPart>6.5&&aPb.w<127.5)transformed=vec3(0.);`;
export const joinery = patch(
  std({}),
  [
    ['float', 'aPart'],
    ['vec4', 'aPa'],
    ['vec4', 'aPb'],
    ['vec4', 'aPc'],
  ],
  `float part=floor(v_aPart+.5),fw=floor(v_aPb.w+.5),st=mod(fw,16.),use=mod(floor(fw/32.),4.),sd=v_aPc.y,look=mod(floor(v_aPc.x+.5),256.),px=length(fwidth(vL));
  float light=max(step(.68,min(C.r,min(C.g,C.b))),step(128.,fw));vec3 wallC=C;
  vec3 fc=paint(mod(floor(look/4.),8.)),dc=paint(floor(look/32.));float what=floor(v_aPc.x/1024.),shop=step(.5,what)*step(what,1.5),door=step(1.5,what);
  if(shop>.5)fc=mix(dc,fc,step(.6,fract(sd*21.)));
  // drips and dust gather low on everything that is painted
  float grime=.84+.16*smoothstep(-v_aPa.y,-v_aPa.y+.5,vL.y)+.1*(fbm(vL.xy*3.+sd*50.)-.5);
  if(part==4.){
    vec3 toF=(vec4(-vViewPosition,0.)*viewMatrix).xyz;vec3 Uw=vec3(vNi.z,0.,-vNi.x);vec2 k=clamp(vec2(dot(toF,Uw),toF.y)/max(-dot(toF,vNi),1e-3),-6.,6.);
    Pane p;p.cell=v_aPb.yz;p.hs=v_aPa.xy;p.ce=vec2(0.,v_aPa.z);p.bw=v_aPa.w;p.fh=v_aPb.x;p.shop=shop;p.door=door;p.g=step(v_aPb.z,.5);
    vec2 cg=vec2(vL.x,vL.y+v_aPa.z);float hr=h21(p.cell+sd*91.),lit=step(shop>.5?.25:.58,h21(p.cell*1.7+sd*57.));
    vec3 room=roomAt(cg,k,p,sd,use,hr);C=room*.3;gR=.05;
    gE+=lampOf(p.cell,sd)*(.12+room*1.5)*lit*smoothstep(.15,1.,uNight)*1.15;if(shop>.5)gE+=vec3(1.,.9,.75)*room*.16*(1.-uNight);
    // old glass is drawn, not floated: what it mirrors wobbles
    float w=st<.5?.035:.008;gQ=vL.xy;gBump=1.;gS=w*(vec2(vn(vL.xy*vec2(5.,2.3)+sd*90.),vn(vL.yx*vec2(4.,3.)+sd*70.))-.5);
    vec3 dir=normalize(toF),nw=normalize(vNi+Uw*gS.x+vec3(0.,gS.y,0.)+(h21(p.cell+sd)-.5)*.02);float F=shiny(dir,nw);C*=1.-F;gE=gE*(1.-F)+across(dir,nw,sd)*F*.8;
  }else if(part==3.){
    vec2 at=abs(vNl.x)>.5?vec2(vL.z,vL.y+v_aPc.w):vec2(vL.x+v_aPc.z,vL.z);C=stoneOf(wallC,st,sd,light,at,vec2(0.),px)*.92;
  }else if(part==2.){
    vec3 s=scan(3,vL.xz*vec2(1.,1.6)+vL.xy+sd*9.,1.);C=mix(vec3(.27,.28,.3),vec3(.44,.43,.4),step(.5,fract(sd*19.)))*mix(1.,dot(s,vec3(.333)),.5)*(.8+.35*fbm(vL.xz*4.+sd*30.));gBump=.5;gR=.75;
  }else if(part==6.){C=vec3(.42,.3,.1);gR=.3;}
  else if(part==7.){C=mix(wallC,vec3(.78,.76,.7),.6)*grime;gR=.8;}
  else{C=(part==5.?dc:part==1.&&look>3.?mix(fc,paint(0.),step(.35,fract(sd*33.))*step(fract(sd*9.1),.9)):fc)*grime;
    // brush strokes along the grain
    gR=.34+.2*vn(vL.xy*vec2(60.,9.));}
`,
  {
    scans: true,
    lib: LAYOUT + LOOK + BRICKWORK + MIRROR,
    head: 'varying vec3 vNi,vNl;',
    vertex: `${FIT}vL=transformed;vNl=normal;vNi=normalize((modelMatrix*instanceMatrix*vec4(0.,0.,1.,0.)).xyz);`,
    attrs: 'attribute vec2 aAnc;',
  },
);

export const joineryDepth = new THREE.MeshDepthMaterial();
joineryDepth.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nattribute vec2 aAnc;attribute float aPart;attribute vec4 aPa,aPb;',
    )
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${FIT}`);
};
