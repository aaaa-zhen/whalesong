import * as THREE from 'three'
import { rng, geo, mesh, group, cos, sin, TAU } from './math.js'
import { height } from './dunes.js'
import { routePoint } from './beacons.js'
import { atmos, shadowGL } from './light.js'

const grasses = `
  uniform float uTime,uWind;
  uniform vec3 uHero;
  varying vec3 vColor,vP;
  varying float vStem;
  void main(){
    vec3 p=position;
    vStem=uv.x;
    float t=uTime*2.31+uv.y;
    float bend=uv.x*uv.x;
    vec2 diff=p.xz-uHero.xz;
    p.xz+=diff*.26*bend*(1.-smoothstep(.1,.97,length(diff)));
    p.x-=.138*(.61+.41*sin(.56*p.z+uv.y+t)+.26*sin(1.3*p.x+t*1.32))*bend;
    p.z+=.061*sin(2.1*p.x+t)*bend;
    vP=p;
    vColor=color;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`
const fibers = `
  ${atmos}
  ${shadowGL}
  varying vec3 vColor,vP;
  varying float vStem;
  void main(){
    vec3 ray=vP-cameraPosition;
    float l=length(ray);
    if(l>101.)discard;
    float s=sat(dot(ray/l,uSun));
    float sh=1.-occlusion(vP+uLight*.24);
    float tip=smoothstep(.32,.79,vStem);
    vec3 base=vColor*mix(cAmbient,cEdge,.23+.67*sh);
    base+=mix(cAmbient,cLit,sh)*(.05+.34*tip)*smoothstep(.25,1.,s);
    base+=tip*cAccent*sq(s)*.26;
    base=mix(base,cHalf,.5*smoothstep(46.,97.,l));
    gl_FragColor=vec4(mist(base,vP),1.);
  }`
class Tufts {
  constructor(seed) {
    this.r = rng(seed)
    this.grass = { p: [], idx: [], uv: [], co: [] }
    this.stones = { p: [], idx: [], co: [] }
  }
  stem(x, y, z, length, angle, lean, width, plume, shade) {
    const g = this.grass,
      r = this.r
    const c = cos(angle),
      s = sin(angle),
      first = g.p.length / 3
    const rings = plume ? 8 : 4
    const phase = r(0.0, 1.25)
    const dx = cos(angle * 3.26),
      dz = sin(angle * 3.26)
    for (let j = 0; j <= rings; j++) {
      const k = j / rings,
        q = k * k
      const px = x + length * (s * lean * k - 0.439 * q),
        py = y + length * (k - 0.13 * lean * q),
        pz = z + length * (c * lean * k + 0.11 * q)
      const radius =
        width * (plume ? (j === rings ? 0 : j >= 6 ? (j === 6 ? 1.1 : 1.59) : 0.262) : 1 - k ** 2.15)
      const tint = plume && j >= 6 ? shade * 1.19 : shade * (0.25 + 0.62 * k)
      for (let dir of [-1, 1]) {
        g.p.push(px + dx * radius * dir, py + 0.003 * dir, pz + dz * radius * dir)
        g.uv.push(k * length, phase)
        g.co.push(tint * 1.16, tint * (0.44 + 0.51 * q), tint * (0.23 + 0.48 * q))
      }
      if (j) {
        const a = first + (j - 1) * 2
        g.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
  }
  tuft(x, z, h, count) {
    const r = this.r
    for (let j = 0; j < count; j++) {
      const a = r(0, TAU),
        rad = r(0.015, 0.17) * h
      const px = x + rad * cos(a),
        pz = z + rad * sin(a)
      const size = h * r(0.36, 1.26),
        plume = j % 5 === 0
      this.stem(
        px,
        height(px, pz) - 0.047,
        pz,
        size * (plume ? 1.17 : 0.78),
        a,
        r(0.04, 0.74),
        h * r(0.011, 0.032),
        plume,
        r(0.51, 1.08),
      )
    }
  }
  pebble(x, z, a) {
    const r = this.r,
      g = this.stones
    const y = height(x, z) - 0.075 * a
    const w = r(0.44, 0.93) * a,
      h = r(0.28, 0.74) * a
    const size = r(0.65, 1.02),
      rot = r(0, TAU),
      n = 6
    const tilt = r(-0.16, 0.13)
    const first = g.p.length / 3
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < n; k++) {
        const f = (k * TAU) / n
        const radius = [0.94, 1, 0.26][j] * r(0.74, 1.18)
        const dx = sin(f) * radius * a,
          dz = cos(f) * radius * w
        const py = [-0.78, 0.44, 0.86][j] * h + tilt * dx
        g.p.push(x + dx * cos(rot) - dz * sin(rot), y + py, z + dz * cos(rot) + dx * sin(rot))
        const v = [0.31, 0.63, 1.21][j] * r(0.78, 1.12) * size
        g.co.push(0.55 * v, 0.324 * v, 0.277 * v)
        if (j > 0) {
          const lo = first + n * (j - 1) + k,
            b = first + n * (j - 1) + ((k + 1) % n)
          g.idx.push(lo, b, lo + n, lo + n, b, b + n)
        }
      }
    for (let i = 1; i < n - 1; i++) g.idx.push(first + 2 * n, first + 2 * n + i, first + 2 * n + i + 1)
  }
  patch(x, z, scale, spread = 1) {
    const r = this.r
    for (let i = 0; i < 8; i++)
      this.pebble(x + r(-1.54, 1.54) * spread, z + r(-1.4, 1.4) * spread, r(0.055, 0.282) * scale)
    for (let i = 0; i < 4; i++)
      this.tuft(x + r(-1.32, 1.32) * spread, z + r(-1.28, 1.28) * spread, r(0.215, 0.71) * scale, 14)
  }
  finish(scene, mat, stone) {
    const out = group(scene)
    const g = this.grass
    if (g.p.length) mesh(out, geo(g.p, g.idx, g.uv, g.co, false), mat)
    const p = this.stones
    if (p.p.length) {
      const m = mesh(out, geo(p.p, p.idx, null, p.co), stone)
      m.layers.enable(1)
    }
    return out
  }
}
export function landscape(scene, u, blocks) {
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexColors: true,
    side: THREE.DoubleSide,
    vertexShader: grasses,
    fragmentShader: fibers,
  })
  const stone = new THREE.ShaderMaterial({
    uniforms: u,
    vertexColors: true,
    side: THREE.DoubleSide,
    vertexShader: `
    varying vec3 vP,vC;
    void main(){
      vP=position; vC=color;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
      ${atmos}
      ${shadowGL}
      varying vec3 vP,vC;
      void main(){
        vec3 normal=normalize(cross(dFdx(vP),dFdy(vP)));
        float sun=dot(normal,uLight);
        float lit=smoothstep(-.05,.32,sun)*(1.-.68*occlusion(vP+normal*.08));
        vec3 f=mix(cAmbient,cEdge,lit);
        vec3 base=mix(vC*f,cSand,.22*lit)+.08*cShade;
        gl_FragColor=vec4(mist(base,vP),1.);
      }`,
  })
  const clusters = []
  function place(tufts, x, z) {
    const root = tufts.finish(scene, mat, stone)
    clusters.push({ root, x, z })
  }
  const start = new Tufts(74)
  for (let [x, z, h, c] of [
    [-5.16, 0.24, 0.87, 43],
    [-4.27, 0.336, 0.55, 31],
    [-4.61, -0.26, 0.51, 23],
    [-3.39, 0.1, 0.32, 22],
    [-5.24, -1.93, 0.46, 21],
    [-4.11, -1.56, 0.211, 16],
    [5.48, 0.18, 0.86, 39],
    [5.11, -0.19, 0.66, 41],
    [4.16, 0.239, 0.71, 35],
    [3.68, -0.37, 0.45, 24],
    [2.77, 0.31, 0.26, 13],
    [4.02, -1.88, 0.39, 22],
    [5.7, -2.62, 0.56, 25],
    [7.21, -5.33, 0.697, 27],
    [-11.72, -11.84, 1.43, 35],
    [8.36, -8.23, 0.81, 22],
  ])
    start.tuft(x, z, h, c)
  const r = rng(4908)
  for (let j = 0; j < 46; j++) {
    const x = r(2.67, 5.94) * (r() < 0.5 ? 1 : -1),
      z = r(-2.09, 1.71)
    start.pebble(x, z, r(0.021, 0.136))
  }
  for (const [x, z, size] of [
    [-5.21, 0.17, 0.51],
    [-4.97, 0.66, 0.26],
    [-4.29, 0.51, 0.24],
    [-3.61, 0.27, 0.099],
    [4.76, 0.09, 0.36],
    [3.14, -0.14, 0.14],
    [4.47, -1.16, 0.225],
  ])
    start.pebble(x, z, size)
  place(start, 0, 0)
  for (let stage = 0; stage < 3; stage++) {
    const n = [4, 7, 8][stage]
    for (let j = 0; j < n; j++) {
      const p = routePoint(stage, (j + 0.48) / n)
      const group = new Tufts(36 + stage * 274 + j * 13)
      for (let i = 0; i < 10; i++) {
        const base = routePoint(stage, (j + r()) / n)
        const off = (r() < 0.5 ? -1 : 1) * r(3.71, 24)
        group.patch(base.x + off, base.z + r(-8, 7), r(0.67, 1.77), r(0.89, 2.31))
      }
      for (const b of blocks) {
        if (Math.abs(b.x - p.x) + Math.abs(b.z - p.z) > 36 || b.r > 3) continue
        group.patch(b.x + r(-1.21, 1.32), b.z + b.r, r(1.2, 2.25))
      }
      place(group, p.x, p.z)
    }
  }
  return (p) => {
    for (const c of clusters) c.root.visible = Math.hypot(p.x - c.x, p.z - c.z) < 136
  }
}
