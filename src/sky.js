import * as THREE from 'three'
import { mesh } from './math.js'
import { atmos } from './light.js'

export function sky(scene, u) {
  const skyMat = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      varying vec3 vRay;
      void main(){
        vRay=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader: `
    ${atmos}
    varying vec3 vRay;
    float skyStars(vec2 p,float size){
      vec2 id=floor(p);
      vec3 seed=texture2D(uNoise,(id+.5)/512.).rgb;
      vec2 v=fract(p)-.1-.8*seed.rg;
      float tw=.7+.3*sin(2.*uTime+seed.r*45.);
      float core=1.-smoothstep(.0,size*(.27+.73*tw),length(v));
      return smoothstep(.92,1.,seed.b)*tw*(core+.075*exp(-dot(v,v)*60.));
    }
    float mass(vec2 p){
      float f=.5*fnoise(p);p=rot*p*2.09;
      f+=.24*fnoise(p);p=rot*p*2.03;
      f+=.13*fnoise(p);p=rot*p*2.21;
      f+=.07*fnoise(p);p=rot*p*2.04;
      f+=.035*fnoise(p);p=rot*p*2.01;
      return f+.02*fnoise(p);
    }
    vec3 cumulus(float angle,float y){
      vec2 p=vec2(angle*3.6+uTime*.007,y*14.45)+vec2(17.04,8.4);
      float w=fbm(p*vec2(.61,.9));
      p+=w*vec2(.32,.46);
      return vec3(mass(p),mass(p+vec2(.022,-.062)),w);
    }
    void main(){
      vec3 d=normalize(vRay);
      float y=max(0.,d.y);
      float s=sat(dot(d,uSun));
      float a=distance(d,uSun);
      float facing=pow(s,5.);
      float skyline=1.-smoothstep(.0,.27,y);
      float glow=exp(-a*3.5);
      vec3 sky=mix(cTop*.82,cMid,exp(-y*4.6));
      sky=mix(sky,cLow,exp(-y*9.55)*.89);
      sky=mix(sky,cHorizon,exp(-y*18.)*(.62+.38*facing));
      sky=mix(sky,cHalo,glow*.57*(1.-uNight*.4));
      float angle=atan(d.x,-d.z);
      vec2 polar=vec2(angle,asin(clamp(d.y,-1.,1.)));
      vec2 q=d.xz/(.18+y);
      vec2 stria=vec2(q.x*2.4,q.y*5.7)+vec2(uTime*.011,10.2);
      float vapor=fbm(stria + fbm(stria*.42)*1.2);
      float feather=n(stria*vec2(5.,37.)+vapor);
      float streak=smoothstep(.42,.77,vapor+.025*feather);
      sky=mix(sky,cCloud,streak*.20*smoothstep(.0,.18,y));
      sky+=cCloud*.015*feather*smoothstep(.3,.6,vapor);
      vec2 sp=(polar+vec2(6.2831853*step(0.,-angle),0.))*71.;
      float stars=skyStars(sp,.056)+skyStars(sp*.47+80.3,.044);
      sky+=stars*vec3(1.,.95,.82)*smoothstep(.02,.22,y)*(.17+uNight*1.72)*(1.-.85*facing);
      if(uNight>.001){
        float veil=fbm(vec2(d.x*.9+d.z*.48,polar.y*6.)+vec2(.0,uTime*.013));
        float curtain=fbm(vec2(d.x*19.+d.z*3.+polar.y*1.8,veil*2.6)+uTime*.019);
        float light=exp(-abs(y-.12-veil*.34)*8.)*smoothstep(.16,.56,veil);
        sky+=mix(vec3(.08,.46,.42),vec3(.29,.1,.52),sat(y*2.))*light*curtain*uNight;
      }
      vec3 sunlight=mix(vec3(1.,.53,.15),vec3(.52,.61,1.),uNight);
      sky+=sunlight*(.235*exp(-a*6.5)+.43*exp(-a*16.));
      float radius=mix(.062,.042,uNight);
      float edge=1.-smoothstep(radius-.0008,radius+.0008,a);
      sky=mix(sky,cSun+vec3(.08,.075,.045),edge);
      sky+=sunlight*.17*exp(-abs(a-radius)*105.);
      // Stretched bands of sunlit, wind-sheared cloud.
      // Crossfade two longitude charts on the back of the sky dome.
      vec3 field;
      if(d.z>.29){
        float wrapped=angle<0.?angle+6.2831853:angle;
        field=cumulus(wrapped,y);
        if(d.x<0. && d.z<.87)field=mix(cumulus(angle,y),field,smoothstep(.29,.87,d.z));
      }else field=cumulus(angle,y);
      float density=field.r,nimbus=field.g,w=field.b;
      float banks=smoothstep(.052,.125,y)*(1.-smoothstep(.13,.48,y));
      density+=banks*.058-.065*smoothstep(.08,.33,y)-.085*(1.-smoothstep(.02,.1,y))-.07*exp(-a*4.);
      float alpha=smoothstep(.515,.604,density);
      float border=smoothstep(.44,.62,nimbus)-smoothstep(.54,.75,density);
      vec3 cloud=mix(cCloud,cCloudShade,smoothstep(.49,.78,nimbus+.12*(density-.5)));
      cloud=mix(cloud,cCloud,.22*skyline+.16*facing);
      cloud+=sunlight*max(0.,density-nimbus)*1.9;
      cloud+=cCloud*(.25*facing+.43*glow)*max(.0,1.-border);
      float rim=smoothstep(.47,.54,density)*(1.-smoothstep(.52,.61,density));
      sky=mix(sky,cloud,alpha*(.67+.13*w)*smoothstep(.0,.065,y));
      sky+=sunlight*(rim*.13+glow*.06);
      if(uSea>2.5){
        // Wind folds the sheets of aurora into long, filamented bands.
        float plane=d.x+.47*d.z;
        float h=.195+.064*sin(plane*7.+uTime*.11)+.102*sin(plane*2.7-uTime*.074);
        float ripple=.5+.5*sin(plane*18.+d.z*8.+uTime*.29);
        float rays=.51+.49*fbm(vec2(plane*105.+y*9.+.76*sin(plane*12.+uTime*.41),uTime*.16));
        float offset=y-h-ripple*.042;
        float veil=smoothstep(-.038,.018,offset)*exp(-max(0.,offset)*6.6);
        vec3 emission=mix(vec3(.04,.96,.81),vec3(.41,.13,.88),sat(.11+offset*4.));
        sky+=emission*veil*rays*(.35+.56*ripple)*(.81+.4*smoothstep(1.,8.,uFinal));
        float galaxy=pow(sat(1.-abs(dot(d,normalize(vec3(-.48,.85,.24))))),12.);
        sky+=vec3(.29,.23,.47)*galaxy*fbm(polar*15.)*smoothstep(.02,.23,y);
        sky+=vec3(.57,.79,1.)*skyStars(sp*1.72,.096)*smoothstep(.04,.21,y)*(1.+galaxy*4.);
        // A silver band circling the distant moon.
        vec2 moon=d.xy-uSun.xy;
        moon=mat2(.95,-.312,.312,.95)*moon;
        float band=length(moon*vec2(1.,4.9));
        float rings=smoothstep(.064,.069,band)*(1.-smoothstep(.115,.12,band));
        rings*=step(0.,-d.z)*max(1.-edge,step(moon.y,0.));
        sky+=vec3(.58,.67,1.)*rings*(.26+.19*sin(369.*band));
      }
      if(uSea>1.5&&uSea<2.5){
        float billows=fbm(vec2(angle*6.+uTime*.014,polar.y*10.));
        float puff=1.-smoothstep(.035,.124,y-(billows-.43)*.39);
        sky=mix(sky,mix(cCloudShade,cCloud,smoothstep(-.054,.045,y+.051*billows)),.88*puff);
      }
      sky=mix(sky,mix(cHorizon,cLow,.3),1.-smoothstep(-.055,.008,d.y));
      gl_FragColor=vec4(sky,1.);
    }`,
  })
  const dome = mesh(scene, new THREE.SphereGeometry(1, 32, 16), skyMat)
  dome.frustumCulled = false
  dome.renderOrder = -1000
}
