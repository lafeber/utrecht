import { patch, std } from './patch.js';
export const ground = patch(
  std({}),
  [['float', 'kind']],
  `
    vec2 p=vL.xz;float k=floor(v_kind+.5),id=0.,px=length(fwidth(p));float near=1.-smoothstep(.02,.16,px);float big=fbm(p*.13),mid=vn(p*1.3);
    if(k<.5||k==7.||k==10.){float b=brick(k==7.?p.yx:p,vec2(.21,.1),.012,id);C=k<.5?vec3(.40,.245,.19):k==7.?vec3(.25,.23,.23):vec3(.40,.385,.37);C*=mix(1.,.8+.4*id,near)*mix(1.,mix(.55,1.,b),near);}
    else if(k==1.){C=vec3(.19,.19,.2)*(.9+.2*mix(.5,h21(floor(p*60.)),near));}
    else if(k==2.){C=vec3(.42,.135,.1)*(.9+.2*mix(.5,h21(floor(p*60.)),near));}
    else if(k==3.){float b=brick(p,vec2(.3),.014,id);C=vec3(.47,.46,.44)*mix(1.,.9+.2*id,near)*mix(1.,mix(.62,1.,b),near);}
    else if(k==4.){C=mix(vec3(.13,.23,.06),vec3(.24,.33,.1),fbm(p*.9))*(.8+.4*mix(.5,vn(p*vec2(38.,31.)),near));}
    else if(k==5.){C=mix(vec3(.12,.1,.06),vec3(.13,.2,.06),fbm(p*2.));}
    else if(k==6.){C=mix(vec3(.36,.33,.29),vec3(.25,.29,.15),smoothstep(.45,.62,fbm(p*.22)));C*=.88+.24*vn(p*7.);}
    else if(k==8.){C=vec3(.3,.27,.25)*(.6+.8*mix(.5,vn(p*22.),near));}
    else if(k==12.){C=vec3(.45,.44,.41)*(.75+.35*fbm(p*2.))*mix(1.,.75,step(.96,fract((p.x+p.y)*.7)));}
    else if(k==9.){C=vec3(.45,.44,.42)*(.72+.28*step(.12,fract((p.x+p.y)*1.6)));}
    else{C=vec3(.6,.51,.36)*(.85+.3*vn(p*5.));}
    C*=.84+.3*big+.06*mid;`,
);
