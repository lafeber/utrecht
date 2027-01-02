// What walls and the real windows in them share. world/layout.js counts the same way.

/** Finds the window a spot on a wall belongs to. Needs: q, size W x H, the style word, and the two rows of numbers. */
export const LAYOUT = `
struct Pane{vec2 cell,c,hs,ce;float fh,bw,shop,door,g,ok;};
Pane pane(vec2 q,float W,float H,float fw,vec4 a,vec4 b){
  Pane p;float dr=mod(floor(fw/16.),2.),use=mod(floor(fw/32.),4.),n=max(1.,mod(a.x,64.)),fl=max(1.,mod(floor(a.x/64.),16.)),dc=floor(a.x/1024.)-1.;
  p.bw=max(a.z,.1);p.cell.x=clamp(floor((q.x-a.y)/p.bw),0.,n-1.);float up=fl>1.5&&q.y>a.w?1.:0.,f2=(H-a.w)/max(1.,fl-1.);
  p.cell.y=up>.5?min(1.+floor((q.y-a.w)/f2),fl-1.):0.;p.fh=up>.5?f2:a.w;
  p.c=vec2(q.x-a.y-(p.cell.x+.5)*p.bw,q.y-(up>.5?a.w+(p.cell.y-1.)*f2:0.));p.g=1.-up;
  p.shop=p.g*dr*step(.5,use)*step(use,2.5);p.door=p.g*dr*step(abs(p.cell.x-dc),.1);p.hs=b.xy;p.ce=vec2(0.,b.z);
  if(p.g>.5){p.hs.y=min(b.y*1.06,p.fh*.34);p.ce.y=max(p.hs.y+.3,min(.72+p.hs.y,p.fh*.56));}
  if(p.shop>.5){p.hs=vec2(p.bw*.45,(min(p.fh*.82,2.95)-.06)*.5);p.ce.y=p.hs.y+.06;}
  if(p.door>.5){p.hs=vec2(min(.52,p.bw*.42),min(1.22,p.fh*.42));p.ce.y=p.hs.y+.05;}
  p.ok=step(q.y,H-.05)*step(-.1,q.y);return p;}
// near the player real windows stand in holes: at is the spot itself, in the world
bool hole(Pane p,vec3 at,vec3 n,float flags,vec4 near){
  if(flags<255.5)return false;vec2 d=abs(p.c-p.ce)-p.hs;if(max(d.x,d.y)>0.)return false;
  vec2 m=p.ce-p.c;vec3 o=at+vec3(n.z,0.,-n.x)*m.x+vec3(0.,m.y,0.);return distance(o,near.xyz)<near.w;}
`;

/** How deep frames lie in the wall: old, middle, new; shops; doors. Also in world/windows.js. */
export const DEEP = [0.12, 0.09, 0.07, 0.1, 0.16];

/** Colours of paint, and what stands behind a window. */
export const LOOK = `
vec3 paint(float k){k=floor(k+.5);return k<.5?vec3(.74,.73,.68):k<1.5?vec3(.74,.67,.5):k<2.5?vec3(.03,.085,.06):k<3.5?vec3(.065,.07,.075):k<4.5?vec3(.16,.075,.04):k<5.5?vec3(.36,.38,.38):k<6.5?vec3(.19,.03,.03):vec3(.035,.065,.15);}
float deepOf(float st,float shop,float door){return door>.5?${DEEP[4]}:shop>.5?${DEEP[3]}:st<.5?${DEEP[0]}:st<1.5?${DEEP[1]}:${DEEP[2]};}
// the bars in the glass: d from the middle of a window of half size hs
float bars(vec2 d,vec2 hs,float st,float b,float w,float px){
  vec2 f=d/hs;float e=w*.5+px,x=9.,y=9.;
  if(st<.5){y=abs(f.y-.28)*hs.y;if(b<.5)x=abs(f.x)*hs.x;else if(b>1.5){x=abs(abs(f.x)-.33)*hs.x;y=min(y,min(abs(f.y+.16),abs(f.y+.58))*hs.y);}}
  else if(st<1.5){y=abs(f.y-.42)*hs.y;if(b<.5)x=f.y>.42?abs(mod(f.x*2.,1.)-.5)*hs.x*.5:abs(f.x)*hs.x;else if(b<1.5)x=abs(abs(f.x)-.36)*hs.x;else if(f.y<.42)x=abs(f.x-.3)*hs.x;}
  else if(b<.5)x=abs(f.x-.3)*hs.x;else if(b>1.5)x=abs(f.x)*hs.x;
  return smoothstep(e,e-px-.006,min(x,y));}
// the room: a box of a bay wide and a storey high; whatever wall the eye meets first. cg: on the glass, k: where the eye goes per metre
vec3 roomAt(vec2 cg,vec2 k,Pane p,float sd,float use,float hr){
  float D=p.shop>.5?4.6:3.4;vec3 room;vec2 ph=vec2(cg.x/p.bw+.5,cg.y/p.fh);vec2 kk=vec2(k.x/p.bw,k.y/p.fh);
  vec2 tt=(step(0.,kk)-ph)/(kk+sign(kk)*1e-4+1e-6);float tb=D,tm=min(min(tt.x,tt.y),tb);vec3 at3=vec3(ph+kk*tm,tm/D);
  vec3 wc=mix(vec3(.62,.58,.5),mix(vec3(.5,.55,.5),vec3(.58,.42,.32),step(.6,hr)),step(.35,hr));
  if(tm==tb){room=wc;vec2 pf=abs(at3.xy-vec2(.3+.4*fract(hr*7.),.58))-vec2(.13,.12);room=mix(room,vec3(.12,.1,.09)+.3*vec3(fract(hr*13.),fract(hr*17.),fract(hr*23.)),step(max(pf.x,pf.y),0.)*step(.3,fract(hr*11.)));
    room=mix(room,vec3(.2,.13,.08)*(.6+.7*h21(vec2(floor(at3.x*34.),floor(at3.y*7.)))),step(.62,fract(hr*31.))*step(at3.x,.45)*step(at3.y,.75));}
  else if(tt.y<tt.x)room=k.y>0.?vec3(.7,.69,.66):vec3(.3,.19,.11)*(.8+.3*step(.5,fract(at3.x*p.bw*4.)));
  else room=wc*.85;
  room*=mix(1.,.3,at3.z);
  if(p.shop>.5){ // goods in the window and on shelves behind it
    vec2 s1=cg+k*.55;vec2 si=floor(s1/vec2(.34,.42));float sh=h21(si+sd*7.);vec2 sf=abs(fract(s1/vec2(.34,.42))-vec2(.5,.38))-vec2(.2+.2*sh,.3*sh+.05);
    vec3 gc=mix(vec3(.5,.42,.32),vec3(fract(sh*7.),fract(sh*13.),fract(sh*29.)),.38)*(.35+.6*fract(sh*41.));float round_=step(.55,fract(sh*17.));float inG=round_>.5?step(length((fract(s1/vec2(.34,.42))-vec2(.5,.3))*vec2(.34,.42)),.05+.08*sh):step(max(sf.x,sf.y),0.);room=mix(room,gc*(1.-.35*fract(s1.x/.34)),inG*step(s1.y,use>1.5?.9:1.5)*step(.25,sh));room=mix(room,vec3(.3,.2,.12),step(fract(s1.y/.42),.05)*step(s1.y,1.5));
  }else if(p.door<.5){
    // a blind, drawn down some way, or net curtains that let the light through
    float w=fract(hr*43.);vec2 bl=cg+k*.05;if(w<.24){float low=p.ce.y+p.hs.y*(1.-2.*fract(hr*71.)*.8);room=mix(room,mix(vec3(.72,.69,.6),vec3(.5,.5,.47),step(.5,fract(hr*19.)))*(.94+.06*sin(bl.y*160.)),step(low,bl.y));}
    else if(w<.44)room=mix(room,vec3(.78,.77,.73)*(.8+.2*sin(bl.x*60.+2.*sin(bl.x*9.+hr*30.))),.72*step(bl.y,p.ce.y+p.hs.y*(w<.36?1.:.1)));
    // curtains, half of the windows; plants on the sill of some
    vec2 cc=cg+k*.07;float cu=smoothstep(p.hs.x*.5,p.hs.x*.56,abs(cc.x))*step(.5,hr);room=mix(room,vec3(.6,.57,.5)*(.72+.28*sin(cc.x*46.+hr*9.)),cu);
    vec2 pl=cg+k*.2-vec2((fract(hr*5.)-.5)*p.hs.x,p.ce.y-p.hs.y+.2);float leaf=length(pl*vec2(1.,.8))-.13-.05*sin(atan(pl.y,pl.x)*7.+hr*20.);
    room=mix(room,vec3(.07,.13,.04)*(.7+.6*vn(pl*30.)),step(leaf,0.)*step(.68,fract(hr*3.))*p.g);
  }
  return room;}
vec3 lampOf(vec2 cell,float sd){return mix(vec3(1.,.62,.28),vec3(1.,.83,.6),h21(cell+sd));}
`;

/** Which brick or plaster a house is of. t: how far the eye moves along the wall per metre of depth. */
export const BRICKWORK = `
vec3 stoneOf(vec3 C,float st,float sd,float light,vec2 at,vec2 t,float px){
  float pick=fract(sd*53.7);int k;float c=.75;
  if(light>.5){if(pick<.45){k=22;c=.35;gBump=1.;}else{k=23;c=.3;gBump=1.2;vec3 r=scan(3,at*.8+sd*7.,2.3);C*=mix(1.,dot(r,vec3(.333)),.3);}}
  else{gBump=1.25;k=st<.5?(pick<.3?21:pick<.55?1:pick<.82?20:0):st<1.5?(pick<.42?8:pick<.8?20:0):(pick<.6?2:8);}
  if(k==21)at*=.8;
  vec2 q=relief(k,at,t,px);float h=heightAt(k,q);vec3 s=scan(k,q,1.);if(k==21)s=mix(vec3(dot(s,vec3(.3,.6,.1))*.25+.75),s,.55);
  C*=mix(vec3(dot(s,vec3(.3,.6,.1))),s,c);return C*mix(1.,.62+.45*h,1.-smoothstep(.004,.012,px));}
`;

/** What glass mirrors: the sky, and below it the dark houses across the street. d: the way in, n: out of the wall. */
export const MIRROR = `
vec3 across(vec3 d,vec3 n,float sd){vec3 r=reflect(d,n);float a=atan(r.x,r.z)*5.,i=floor(a),f=abs(fract(a)-.5);
  float top=.34+.2*h21(vec2(i,floor(sd*9.)))-.16*f*step(.5,h21(vec2(i,3.)));vec3 sky=mix(uHor,uTop,smoothstep(0.,.75,r.y));
  return mix(sky*(.07+.1*h21(vec2(floor(a*6.),floor(r.y*28.)))),sky,smoothstep(top-.01,top+.01,r.y));}
float shiny(vec3 d,vec3 n){return .09+.9*pow(1.-clamp(-dot(d,n),0.,1.),5.);}
`;
