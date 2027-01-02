import * as THREE from 'three';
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
  ],
  `
    vec2 q=v_aU;float W=v_aP.x,H=v_aP.y,sd=v_aP.z,fw=floor(v_aP.w+.5),st=mod(fw,16.),dr=mod(floor(fw/16.),2.),use=mod(floor(fw/32.),4.),px=length(fwidth(q));
    if(st==7.){gBump=0.;gR=.55;gE+=vec3(1.,.72,.38)*uNight*.05*C;}
    else if(st==8.){ // dressed stone of mouldings and tracery: smooth, pale where rain washes it, sooty elsewhere
      vec3 s=scan(3,q*1.1+sd,.5);C*=mix(1.,dot(s,vec3(.4)),.5);gBump=.5;float soot=fbm(vec2(q.x*.5,q.y*.16)+3.);
      C*=mix(vec3(1.12,1.08,1.),vec3(.5,.47,.42),smoothstep(.38,.72,soot));C*=.84+.3*fbm(q*2.1);
      gE+=C*vec3(1.,.7,.36)*uNight*.3*exp(-max(q.y-20.,0.)*.006);}
    else if(st==6.){C*=blocks(q,px);gBump=1.1;
      gE+=C*vec3(1.,.7,.36)*uNight*.32*(.55+.45*fbm(q*vec2(.4,.1)))*exp(-max(q.y-20.,0.)*.006);}
    else if(st<9.){
      // which brick: rough hand-made ones on old houses, neat ones on later ones, plaster on the light ones
      float light=max(step(.68,min(C.r,min(C.g,C.b))),step(128.,fw)),pick=fract(sd*53.7);vec3 N=normalize(cross(dFdx(vL),dFdy(vL)));vec2 at=q+vec2(floor(sd*97.)*.37,0.);
      if(st==3.){if(C.r>C.b*1.75){vec3 s=scan(1,at,1.);C*=mix(vec3(dot(s,vec3(.3,.6,.1))),s,.5)*(.8+.35*fbm(q*.2+sd*7.));gBump=1.3;}else{C*=blocks(at,px);gBump=1.1;}}
      else if(st==5.){vec3 s=scan(1,at,1.15);C*=mix(vec3(dot(s,vec3(.3,.6,.1))),s,.45);gBump=1.4;}
      else if(light>.5){vec3 s=scan(3,at,1.7);C*=mix(1.,dot(s,vec3(.333)),.45);gBump=.6;}
      else{vec3 s=st<.5?(pick<.55?scan(1,at,1.):scan(0,at,1.)):st<1.5?(pick<.6?scan(8,at,1.):scan(0,at,1.)):(pick<.5?scan(2,at,.28):scan(8,at,1.));
        C*=mix(vec3(dot(s,vec3(.3,.6,.1))),s,.75);gBump=1.3;}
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
      }else if(H>.5){
        float mo=step(1.5,st),bwT=mix(mix(1.55,2.1,step(.5,st)),2.7,mo),n=max(1.,floor(W/bwT)),bw=W/n,fl=max(1.,floor(H/mix(3.25,2.95,step(.5,st))+.25)),fh=H/fl;
        vec2 cell=vec2(floor(q.x/bw),floor(q.y/fh));vec2 c=vec2((fract(q.x/bw)-.5)*bw,q.y-cell.y*fh);
        float g=1.-step(.5,cell.y),shop=g*dr*step(.5,use)*step(use,2.5);float door=g*dr*step(abs(cell.x-floor(fract(sd*17.3)*n)),.1);
        vec2 hs=vec2(min(mix(.5,.95,mo),bw*.36),min(fh*mix(.31,.27,mo),mix(.95,.8,mo))),ce=vec2(0.,fh*.54);
        if(shop>.5){hs=vec2(bw*.45,fh*.38);ce.y=fh*.44;}
        if(door>.5){hs=vec2(.52,min(1.22,fh*.42));ce.y=hs.y+.05;}
        // Depth without triangles: follow the line of sight into the wall, first to the frame, then to the glass, then into the room.
        vec3 toF=(vec4(-vViewPosition,0.)*viewMatrix).xyz;vec3 Nw=N*(dot(N,toF)>0.?-1.:1.);vec3 Uw=normalize(vec3(Nw.z,0.,-Nw.x)+vec3(0.,0.,1e-5));
        float into=max(-dot(toF,Nw),1e-3);vec2 k=clamp(vec2(dot(toF,Uw),toF.y)/into,-6.,6.)*(1.-smoothstep(.02,.07,px));
        float deep=mix(mix(.17,.1,step(.5,st)),.07,mo);if(shop>.5&&door<.5)deep=.12;if(door>.5)deep=.24;
        float ok=step(q.y,H-.05)*step(-.1,q.y);
        vec2 d0=abs(c-ce)-hs;float win=smoothstep(px,-px,max(d0.x,d0.y))*ok;
        // lintel and sill, on the face of the wall
        float lint=smoothstep(px,-px,max(abs(c.x)-hs.x-.1,abs(c.y-ce.y-hs.y-.09)-.09))*ok*(1.-mo);float sill=smoothstep(px,-px,max(abs(c.x)-hs.x-.08,abs(c.y-ce.y+hs.y+.05)-.05))*ok*(1.-door);
        C=mix(C,st<.5&&light<.5&&fract(sd*77.)>.5?mix(C*.8,vec3(.45,.43,.38),step(.5,fract((c.x+hs.x)*2.2))*step(.55,fract(sd*41.))):C*.72,lint);C=mix(C,vec3(.42,.41,.38),sill);
        vec3 brickC=C;vec2 cf=c+k*deep;vec2 d=abs(cf-ce)-hs;float e=max(d.x,d.y),fr=.085;
        float side_=smoothstep(-px,px,e)*win;                       // looks at the side of the opening
        float gl=smoothstep(px,-px,e+fr);vec2 cg=c+k*(deep+.035);   // the glass lies a little behind its frame
        float bar=st<.5?max(smoothstep(.035+px,.02,abs(cf.x)),smoothstep(.035+px,.02,abs(cf.y-ce.y-hs.y*.3))):smoothstep(.04+px,.02,abs(cf.x-hs.x*.3));
        if(st<.5&&fract(sd*63.)>.55)bar=max(bar,smoothstep(.02+px,.01,abs(abs(cf.y-ce.y+hs.y*.33)-.0))*.9); // small panes
        float tl=door*step(ce.y+hs.y-.42,cf.y); // light above the door
        if(door+shop>.5)bar=shop>.5&&door<.5?max(smoothstep(.05+px,.02,abs(cf.y-ce.y-hs.y*.6)),smoothstep(-hs.y+.45+px,-hs.y+.43,cf.y-ce.y)):door*smoothstep(.045+px,.03,abs(cf.y-ce.y-hs.y+.42));
        vec3 fc=mix(vec3(.72,.71,.66),vec3(.16,.17,.18),step(.55,fract(sd*9.1))*mo);
        vec3 dc=mix(vec3(.035,.1,.07),mix(vec3(.2,.035,.035),vec3(.04,.07,.15),step(.5,fract(sd*5.9))),step(.4,fract(sd*3.7)));
        if(shop>.5)fc=mix(dc*.8,fc,step(.6,fract(sd*21.)));
        float hr=h21(cell+sd*91.),lit=step(shop>.5?.25:.58,h21(cell*1.7+sd*57.));
        // the room: a box of a bay wide and a storey high; whatever wall the eye meets first
        vec3 room=vec3(.05,.055,.06);
        float seen=1.-smoothstep(.03,.09,px);
        if(win>.01&&gl>.01){
          float D=shop>.5?4.6:3.4;vec2 ph=vec2(cg.x/bw+.5,(cg.y)/fh);vec2 kk=vec2(k.x/bw,k.y/fh);
          vec2 tt=(step(0.,kk)-ph)/(kk+sign(kk)*1e-4+1e-6);float tb=D,tm=min(min(tt.x,tt.y),tb);vec3 at3=vec3(ph+kk*tm,tm/D);
          vec3 wc=mix(vec3(.62,.58,.5),mix(vec3(.5,.55,.5),vec3(.58,.42,.32),step(.6,hr)),step(.35,hr));
          if(tm==tb){room=wc;vec2 pf=abs(at3.xy-vec2(.3+.4*fract(hr*7.),.58))-vec2(.13,.12);room=mix(room,vec3(.12,.1,.09)+.3*vec3(fract(hr*13.),fract(hr*17.),fract(hr*23.)),step(max(pf.x,pf.y),0.)*step(.3,fract(hr*11.)));
            room=mix(room,vec3(.2,.13,.08)*(.6+.7*h21(vec2(floor(at3.x*34.),floor(at3.y*7.)))),step(.62,fract(hr*31.))*step(at3.x,.45)*step(at3.y,.75));}
          else if(tt.y<tt.x)room=k.y>0.?vec3(.7,.69,.66):vec3(.3,.19,.11)*(.8+.3*step(.5,fract(at3.x*bw*4.)));
          else room=wc*.85;
          room*=mix(1.,.3,at3.z);
          if(shop>.5){ // goods in the window and on shelves behind it
            vec2 s1=cg+k*.55;vec2 si=floor(s1/vec2(.34,.42));float sh=h21(si+sd*7.);vec2 sf=abs(fract(s1/vec2(.34,.42))-vec2(.5,.38))-vec2(.2+.2*sh,.3*sh+.05);
            vec3 gc=mix(vec3(.5,.42,.32),vec3(fract(sh*7.),fract(sh*13.),fract(sh*29.)),.38)*(.35+.6*fract(sh*41.));float round_=step(.55,fract(sh*17.));float inG=round_>.5?step(length((fract(s1/vec2(.34,.42))-vec2(.5,.3))*vec2(.34,.42)),.05+.08*sh):step(max(sf.x,sf.y),0.);room=mix(room,gc*(1.-.35*fract(s1.x/.34)),inG*step(s1.y,use>1.5?.9:1.5)*step(.25,sh));room=mix(room,vec3(.3,.2,.12),step(fract(s1.y/.42),.05)*step(s1.y,1.5));
          }else{
            // curtains, half of the windows; plants on the sill of some
            vec2 cc=cg+k*.07;float cu=smoothstep(hs.x*.5,hs.x*.56,abs(cc.x))*step(.5,hr);room=mix(room,vec3(.6,.57,.5)*(.72+.28*sin(cc.x*46.+hr*9.)),cu);
            vec2 pl=cg+k*.2-vec2((fract(hr*5.)-.5)*hs.x,ce.y-hs.y+.2);float leaf=length(pl*vec2(1.,.8))-.13-.05*sin(atan(pl.y,pl.x)*7.+hr*20.);
            room=mix(room,vec3(.07,.13,.04)*(.7+.6*vn(pl*30.)),step(leaf,0.)*step(.68,fract(hr*3.))*g);
          }
        }
        room=mix(vec3(.05,.055,.06),room,seen);
        vec2 pc=abs(vec2(abs(cf.x)-.2,abs(cf.y-ce.y+.2)-.5))-vec2(.13,.36);float pe=max(pc.x,pc.y);
        vec3 leafC=dc*(1.-.45*smoothstep(.035+px,.0,abs(pe))*step(px,.06))*(1.+.12*step(pe,0.));
        leafC=mix(leafC,vec3(.5,.38,.12),step(length(cf-vec2(ce.x+hs.x-.2,1.02)),.035)); // knob
        float isDoor=door*(1.-tl);vec3 inn=isDoor>.5?leafC:room*.3;vec3 V=mix(fc,mix(inn,fc,bar),gl);
        // the sides of the opening are plastered or brick, and lie in the shade of the wall
        vec3 sideC=(st<.5?mix(brickC*.8,vec3(.5,.48,.44),step(.5,fract(sd*23.))):brickC*.8)*(cf.y>ce.y+hs.y?.45:.75);V=mix(V,sideC,side_);
        V*=mix(1.,mix(.62,1.,smoothstep(0.,deep*1.4,ce.y+hs.y-c.y)),seen*(1.-side_));
        C=mix(C,V,win);gS*=1.-max(win,sill);
        float glass=win*gl*(1.-bar)*(1.-side_)*(1.-isDoor);gR=mix(mix(gR,.55,win),.06,glass);
        vec3 lamp=mix(vec3(1.,.62,.28),vec3(1.,.83,.6),h21(cell+sd));
        gE+=lamp*(.12+room*1.5)*lit*glass*smoothstep(.15,1.,uNight)*1.15;
        if(shop>.5)gE+=vec3(1.,.9,.75)*room*glass*.16*(1.-uNight);
        C=mix(C,fc*.9,smoothstep(px,-px,abs(q.y-H+.1)-.1)*(1.-mo)); // gutter board
      }
    }else if(st==10.){float g=min(C.r,min(C.g,C.b))/max(C.r,.01);vec3 s=g>.75?scan(6,q,1.):scan(5,q,.62);C*=mix(vec3(dot(s,vec3(.3,.6,.1))),s,.7);gBump=1.4;C*=.78+.44*fbm(q*.8+sd*9.);C=mix(C,vec3(.13,.15,.06),smoothstep(.55,.75,fbm(q*1.3+sd*20.))*.45);}
    else if(st==12.){C*=scan(6,q,1.2)*(.85+.3*vn(q*vec2(1.6,.4)));}
    else{C*=mix(vec3(1.),scan(7,q,.6),.6)*(.75+.5*fbm(q*.35));gR=.9;}`,
  { scans: true, lib: BLOCKS },
);
