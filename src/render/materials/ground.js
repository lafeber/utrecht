import { patch, std } from './patch.js';
// Kinds: 0 brick 1 asphalt 2 red cycleway 3 slabs 4 grass 5 planting 6 yard 7 parking 8 ballast 9 steps 10 concrete brick 11 sand 12 stone
export const ground = patch(
  std({}),
  [['float', 'kind']],
  `
    vec2 p=vec2(vL.x,-vL.z);float k=floor(v_kind+.5),px=length(fwidth(p));float big=fbm(p*.13),mid=vn(p*1.3);
    // here and there a patch was dug up and laid again
    vec2 pc=floor(p/vec2(3.1,2.3));float laid=step(.93,h21(pc+7.))*step(k,3.5)*step(px,.5);
    if(k==0.){C=vec3(.33,.19,.145)*scan(9,p,1.);C=mix(C,C*vec3(.86,.8,.78),laid);}
    else if(k==7.||k==10.){vec3 s=scan(10,k==7.?p.yx:p,1.);C=(k==7.?vec3(.17,.155,.15):vec3(.27,.255,.24))*mix(vec3(dot(s,vec3(.333))),s,.6);}
    else if(k==1.){C=vec3(.135,.135,.135)*scan(12,p,1.6);gR=max(gR,.75);}
    else if(k==2.){C=vec3(.33,.095,.07)*mix(vec3(1.),scan(12,p+9.,1.6),.7);gR=max(gR,.75);}
    else if(k==3.){C=vec3(.36,.345,.325)*scan(11,p,1.);C*=mix(1.,.8,laid);C*=1.-.25*smoothstep(.55,.8,fbm(p*.9+11.));}
    else if(k==4.){vec3 s=scanLoose(13,p,1.);C=mix(vec3(.12,.17,.045),vec3(.19,.235,.07),fbm(p*.4))*mix(vec3(dot(s,vec3(.3,.6,.1))),s,.55);gBump=1.2;gR=.95;}
    else if(k==5.){C=vec3(.1,.085,.045)*scanLoose(15,p,1.);gR=.95;}
    else if(k==6.){C=mix(vec3(.3,.275,.24)*scanLoose(14,p,1.),vec3(.16,.19,.075)*scanLoose(13,p,1.),smoothstep(.45,.62,fbm(p*.22)));}
    else if(k==8.){C=vec3(.25,.225,.21)*scanLoose(14,p,2.2);gBump=1.6;}
    else if(k==12.){C=vec3(.4,.39,.365)*mix(vec3(1.),scan(14,p,.6),.6)*(.8+.3*fbm(p*2.));gBump=.5;}
    else if(k==9.){C=vec3(.38,.37,.35)*mix(vec3(1.),scan(14,p,.6),.6)*(.72+.28*step(.12,fract((p.x+p.y)*1.6)));}
    else{C=vec3(.52,.44,.31)*scanLoose(14,p,.8);}
    C*=.82+.32*big+.06*mid;`,
  { scans: true },
);
