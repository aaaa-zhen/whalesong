import * as THREE from 'three'
import { mesh, vec, rgb, uniform, rng, attr, geo } from './math.js'

const quad = new THREE.PlaneGeometry(1, 1)
export function flare(parent, x, y, z, w, h, color = 0xffb448, amount = 1, star = 0.0) {
  const material = new THREE.ShaderMaterial({
    uniforms: { tint: uniform(rgb(color)), power: uniform(amount), star: uniform(star) },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv=uv;
        vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
        p.xy+=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz))*position.xy;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform vec3 tint;
      uniform float power,star;
      void main(){
        vec2 d=(vUv-.5)*2.;
        float l=length(d);
        float core=exp(-l*8.)*.98+pow(max(.0,1.-l),3.)*.34;
        float glint=star*(exp(-abs(d.x)*83.)+exp(-abs(d.y)*98.))*max(0.,1.-l)*.69;
        gl_FragColor=vec4(tint,(core+glint)*power);
      }`,
  })
  const m = mesh(parent, quad, material, x, y, z)
  m.scale.set(w, h, 1)
  m.renderOrder = 6
  return m
}

export function motes(parent, u, count, center, radius, high, kind, seed = 123) {
  const r = rng(seed),
    base = [],
    at = []
  for (let i = 0; i < count; i++) {
    base.push(r(-1, 1), r(), r(-1, 1))
    at.push(r(), r(), r(), r())
  }
  const g = geo(base, null, null, null, false)
  attr(g, 'seeds', at, 4)
  const m = new THREE.ShaderMaterial({
    uniforms: { ...u, range: uniform(radius), h: uniform(high), k: uniform(kind), power: uniform(1) },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      attribute vec4 seeds;
      uniform float uTime,h,range,power;
      uniform int k;
      uniform vec2 uViewport;
      uniform vec3 uHero;
      varying float vAlpha;
      varying float vSharp;
      void main(){
        float t=uTime;
        vec3 p=position;
        float fade=1.,size=.05;
        if(k==0){
          vec3 off=vec3(range,h,range);
          p.y=p.y*2.-1.;
          p.x-=t*.14*(seeds.y+.47);
          p.y+=.066*sin(seeds.x*88.+t*.72)+t*.008;
          p.z+=t*.027;
          p=mod(p-uHero/off+1.,2.)-1.;
          fade=1.-smoothstep(.54,1.,length(p));
          p=uHero+p*off;
          size=.013+.046*seeds.w;
        }else {
          float v=fract(position.y+t*(.038+.08*seeds.x));
          float phase=seeds.z*6.283+t*mix(.34,.91,seeds.x);
          p.xz=vec2(cos(phase),sin(phase))*range*(.26+.74*seeds.y)*(.66+.61*v);
          p.y=v*h;
          fade=smoothstep(.0,.1,v)*(1.-smoothstep(.62,1.,v));
          size=.063+.13*seeds.w;
        }
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(uViewport.y*size/max(1.,-v.z),1.42,44.);
        float glitter=.55+.45*sin(seeds.y*17.+t*(1.36+seeds.x*3.));
        vAlpha=fade*power*(.14+.98*glitter*glitter)*smoothstep(.5,2.,-v.z);
        vSharp=seeds.w;
      }`,
    fragmentShader: `
      varying float vAlpha;
      varying float vSharp;
      void main(){
        vec2 q=abs(2.*gl_PointCoord-1.);
        float a=1.-smoothstep(.07,.97,length(q));
        float b=1.-smoothstep(.07,.74,q.x+q.y*.86);
        gl_FragColor=vec4(1.,.799,.435,vAlpha*mix(a*a,b+b*.48,vSharp));
      }`,
  })
  const points = new THREE.Points(g, m)
  points.frustumCulled = kind !== 0
  g.boundingSphere = new THREE.Sphere(vec(0, high * 0.5, 0), high * 0.62 + radius)
  points.position.copy(center)
  points.renderOrder = 6
  parent.add(points)
  return points
}

export function pillar(parent, u, y, h, w) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...u, power: uniform(1) },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv=uv;
        vec4 base=modelViewMatrix*vec4(0.,0.,0.,1.);
        vec4 py=modelViewMatrix*vec4(0.,position.y,0.,1.);
        py.x+=position.x*length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*py;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float power,uTime;
      void main(){
        float h=vUv.y,x=abs(vUv.x-.5)*2.;
        float outer=pow(1.-x,4.)*.18;
        float streak=exp(-x*36.)*.56;
        float line=step(.68,sin(x*49.+uTime*.71+h*.27))*exp(-x*7.)*.104;
        gl_FragColor=vec4(1.,.69,.26,power*(outer+streak+line)*pow(1.-h,1.7));
      }`,
  })
  const m = mesh(parent, quad, mat, 0, y + h * 0.5, 0)
  m.scale.set(w, h, 1)
  return m
}

export function hoop(parent, u, x, y, z, r, thick = 0.04) {
  const g = new THREE.RingGeometry(1 - thick, 1, 96)
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...u, amount: uniform(1) },
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float amount,uTime;
      void main(){
        float t=atan(vUv.x-.5,vUv.y-.5);
        gl_FragColor=vec4(1.,.8,.39,(.76+.24*sin(t*24.+uTime*2.))*amount);
      }`,
  })
  const m = mesh(parent, g, mat, x, y, z)
  m.scale.setScalar(r)
  return m
}
