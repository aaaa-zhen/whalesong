import * as THREE from 'three'
import { group, grid, mesh, rng, cos, sin, mix, uniform, TAU, PI } from './math.js'
import { height, towers } from './dunes.js'
import { Mason, stoneMaterial, brass, deep, sandstone, slate, ochre } from './stone.js'
import { atmos } from './light.js'

function flutter(parent, u, x, y, z, length, w, phase = 0, blue = false) {
  const g = grid(38, 6, (s, v) => [s * length, v * w, 0])
  const cloth = new THREE.ShaderMaterial({
    uniforms: { ...u, uStart: uniform(phase), uBlue: uniform(blue ? 1 : 0) },
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 vP;
      varying vec2 vUv;
      uniform float uStart,uTime,uWind;
      void main(){
        float t=uTime*2.9+uStart,s=uv.x,f=sin(10.8*s-t);
        vec3 p=position;
        p.x*=-.94+.013*sin(t-10.*s);
        p.z+=.141*position.x*sin(8.7*s-t)+.2*position.x;
        p.y+=position.x*(.056*f+.023*sin(t*1.36-16.*s+uv.y)-.077);
        vP=(modelMatrix*vec4(p,1.)).xyz;
        vUv=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
      }`,
    fragmentShader: `
      ${atmos}
      varying vec3 vP;
      varying vec2 vUv;
      uniform float uBlue;
      void main(){
        vec2 f=vUv;
        float a=abs(f.y-.5);
        float thread=n(vec2(f.y*69.,1.));
        if(f.x>1.-.22*(.5-a)-.085*thread)discard;
        vec3 N=normalize(cross(dFdx(vP),dFdy(vP)));
        float r=.5+.4*sin(11.*f.x-uTime*2.9);
        vec3 cloth=mix(vec3(.47,.093,.077),vec3(.066,.394,.414),uBlue);
        float trim=step(.432,a)+step(.33,a)*(1.-step(.36,a))+1.-smoothstep(.023,.043,abs(abs(fract(f.x*4.)-.5)+.79*a-.31));
        cloth=mix(cloth,vec3(1.,.69,.31),sat(trim)*.68);
        cloth*=.70+.51*abs(dot(N,uLight))+.11*thread+.14*r;
        cloth+=cEdge*.09;
        gl_FragColor=vec4(mist(cloth,vP),1.);
      }`,
  })
  const flag = mesh(parent, g, cloth, x, y, z)
  flag.frustumCulled = false
}

function archway(m, x, z, yaw, count, base, radius = 6, thick = 1.48, fall = -1) {
  m.at(x, base, z, yaw)
  const span = radius * 2 + 2 * thick
  for (let i = 0; i <= count; i++) {
    const xx = (i - count * 0.5) * span
    const [a, , b] = m.pt(xx, 0, 0)
    const h = base - height(a, b) + 5
    m.block(xx, -h, 0, thick * 2.26, h, 0.68 * radius, slate, 0.8, 0.2)
    m.block(xx, -1.8, 0, thick * 2.46, 1.34, 0.7 * radius, ochre, 0.89)
    m.block(xx, -0.51, 0, thick * 2.42, 0.61, 0.74 * radius, deep, 0.94)
    m.block(xx, 0.05, 0, thick * 2.0, radius + 1.4, 0.51 * radius, slate, 0.71)
    m.block(xx, radius + 1.45, 0, thick * 2.34, 0.43, 0.63 * radius, sandstone)
    if (i === count) continue
    const half = xx + span * 0.5,
      extent = i === fall ? 0.26 * PI : PI
    const n = i === fall ? 4 : 15
    for (let j = 0; j < n; j++)
      m.arc(
        half,
        0,
        0,
        radius + thick * 0.5,
        thick,
        thick * 2.2,
        (j * extent) / n,
        ((j + 1) * extent) / n - 0.009,
        2,
        j % 2 ? slate : deep,
      )
    m.arc(half, 0, 0, radius + 0.05, 0.16, thick * 2.34, 0, extent, 30, brass, 0.083)
    if (i === fall) continue
    m.block(half, radius + thick - 0.12, 0, span, 0.48, thick * 2.44, ochre)
    m.block(half, radius + thick + 0.38, 0, span, 0.59, thick * 2.19, slate)
    for (let j = -2; j < 3; j++)
      if (j % 2 === 0)
        m.block(half + (j * span) / 6, radius + thick + 0.95, 0, 0.9, 0.71, thick * 1.88, slate)
  }
}
function rocks(parent, u, blocks) {
  const r = rng(5240),
    mat = stoneMaterial(u)
  const camps = [
    [-63, -81, 12, 9],
    [-115, -164, 21, 15],
    [119, -194, 31, 19],
    [126, -118, 26, 10],
    [-151, -100, 48, 19],
    [151, -30, 48, 29],
    [-138, 72, 56, 22],
    [76, 120, 51, 15],
    [-110, -262, 46, 14],
    [-126, -274, 27, 14],
    [-49, -252, 28, 12],
    [42, -301, 33, 14],
    [-22, -332, 23, 9],
    [-171, -392, 61, 24],
    [92, -387, 42, 16],
    [185, -448, 47, 24],
    [-100, -512, 50, 18],
    [-29, -595, 57, 25],
    [144, -609, 27, 18],
    [-112, -683, 71, 31],
    [93, -742, 75, 18],
  ]
  function mesa(m, x, y, z, h, w, yaw) {
    const n = 6 + ((r() * 4) | 0),
      slope = r(-0.1, 0.16),
      cut = r(0.42, 0.86)
    const side = [],
      top = r(0.3, 0.88),
      base = r(0.83, 1.02)
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n
      side.push([sin(a) * r(0.84, 1.28), cos(a) * r(0.87, 1.16), r(-0.066, 0.03)])
    }
    m.at(x, y, z, yaw)
    const levels = [
      [-0.45, base * 1.3],
      [0.09, 1.12],
      [cut - 0.216, 0.86],
      [cut - 0.025, 0.8],
      [cut, 0.811],
      [cut + 0.042, 0.789],
      [0.967, top],
      [1, top * 0.89],
    ]
    let prev
    for (let i = 0; i < levels.length; i++) {
      const [v, spread] = levels[i]
      const pts = side.map(([dx, dz, r1]) =>
        m.pt(dx * w * spread + slope * h * v, (v + r1 * Math.min(1, v + 0.45)) * h, dz * w * spread),
      )
      if (prev)
        for (let j = 0; j < n; j++) {
          const k = (j + 1) % n
          m.quad(
            prev[j],
            prev[k],
            pts[k],
            pts[j],
            i === 4 ? ochre : i === 7 ? sandstone : slate,
            0,
            r(0.72, 0.99),
          )
        }
      prev = pts
    }
    for (let j = 0; j < n; j++)
      m.quad(prev[j], prev[(j + 1) % n], m.pt(slope * h, h, 0), m.pt(slope * h, h, 0), ochre)
    blocks.push({ x, z, r: w * 1.015, top: y + h })
  }
  for (const [x, z, h, w] of camps) {
    const m = new Mason(),
      y = height(x, z)
    mesa(m, x, y - 6, z, h, w, r(0, TAU))
    for (let i = 0; i < 7; i++) {
      const a = r(0, TAU),
        off = r(0.42, 1.56) * w
      mesa(m, x + cos(a) * off, y - 8, z + sin(a) * off, r(0.32, 0.99) * h, w * r(0.18, 0.56), a)
    }
    m.finish(parent, mat)
  }
  // Distant sandstone needles, interleaved with atmospheric silhouettes.
  const far = new Mason()
  for (let i = 0; i < 162; i++) {
    const x = r(-555, 555),
      z = r(-956, 361)
    if (x > -292 && x < 292 && z < 141 && z > -769) continue
    const h = r(19, 73),
      w = r(12, 69)
    mesa(far, x, -8, z, h, w, r(0, PI))
  }
  far.finish(parent, mat, false)
}
export function ruins(scene, u, blocks) {
  const mat = stoneMaterial(u),
    r = rng(295)
  const all = group(scene)
  rocks(all, u, blocks)
  function spire(m, x, z, h, w, lean, yaw, broken, flag, ornate = true) {
    const y = height(x, z)
    m.at(x, y, z, yaw, 1, lean)
    m.obelisk(0, 0, 0, h, w, broken, ornate)
    blocks.push({ x, z, r: w * 0.62, top: y + h * 1.07 })
    if (flag) {
      const [a, b, c] = m.pt(0, h * 0.716, 0)
      flutter(all, u, a, b, c, w * 3.58, w * 0.461, x * 0.2, flag === 2)
      if (!broken) flutter(all, u, a, b + w * 0.66, c, w * 2.67, w * 0.094, x, flag === 2)
    }
  }
  const starter = new Mason()
  spire(starter, 10.9, -10.1, 4.85, 1.17, 0.066, -0.28, false, 1)
  spire(starter, 8.91, -9.47, 1.78, 0.79, -0.11, -0.42, true, 0, false)
  spire(starter, 13.45, -10.2, 3.85, 0.95, 0.16, -0.16, true, 0)
  spire(starter, -11.71, -12.4, 5.26, 1.33, -0.29, 0.24, true, 0, false)
  spire(starter, -9.1, -12.7, 3.46, 0.91, 0.53, 0.46, true, 0, false)
  spire(starter, -24.1, -53.3, 7.64, 1.68, -0.13, 0.15, false, 1)
  spire(starter, -15.6, -55.6, 5.2, 1.12, 0.237, 0.09, true, 0, false)
  spire(starter, 16.73, -52.5, 4.4, 1.31, -0.068, -0.27, true, 0)
  spire(starter, 23, -56, 6.4, 1.1, -0.041, -0.19, true, 0)
  spire(starter, 26, -73, 5.4, 1.25, 0.07, -0.38, false, 0)
  starter.finish(all, mat)
  const spans = [
    [-51, -137, 0.09, 4, 12.3, 6.4, 1.37, 1],
    [123, -231, 0.288, 4, 20, 8.5, 2.03, 1],
    [-65, -251, -0.24, 5, 11, 7.9, 1.91, 3],
    [-126, -351, -0.91, 6, 26, 9.3, 2.22, 4],
    [31, -393, -0.47, 4, 16, 9, 1.84, 0],
    [36, -608, 0.26, 7, 25, 11, 2.17, 2],
  ]
  for (const [x, z, yaw, n, y, w, th, broken] of spans) {
    const m = new Mason()
    archway(m, x, z, yaw, n, y, w, th, broken)
    for (let j = 0; j <= n; j++) {
      const [a, , b] = m.pt((2 * j - n) * (w + th), 0, 0)
      blocks.push({ x: a, z: b, top: y + w + th + 1, r: th * 1.24 })
    }
    m.finish(all, mat)
  }
  for (const [x, z, y, radius] of [
    [-132, -208, 14, 12],
    [119, -194, 18, 10],
    [-128, -276, 13, 12],
    [92, -410, 18, 16],
    [-136, -566, 21, 17],
    [22, -745, 39, 21],
  ]) {
    const m = new Mason()
    m.at(x, y, z, r(-0.36, 0.38))
    m.block(0, -11, 0, 14, 12, 14, slate)
    m.block(0, 0, 0, 16, 2, 14, ochre)
    for (let i = 0; i < 12; i++) {
      const off = i === 0 ? 0 : r(5, radius),
        a = r(0, TAU),
        h = i === 0 ? radius * 2.2 : r(0.49, 1.47) * radius,
        w = r(2, 4.9)
      m.obelisk(off * sin(a), -y - 6, off * cos(a), h + y - 3, w * 1.31, i % 3 === 1, false)
    }
    m.finish(all, mat)
  }
  for (const [x, z, count] of [
    [-42, -101, 4],
    [75, -162, 3],
    [-30, -190, 8],
    [-94, -265, 15],
    [-61, -352, 12],
    [31, -458, 12],
    [70, -514, 12],
    [-182, -427, 6],
    [160, -89, 9],
    [141, -266, 11],
    [0, -657, 10],
  ]) {
    const m = new Mason()
    for (let j = 0; j < count; j++) {
      const px = x + r(-32, 32),
        pz = z + r(-26, 26)
      if (towers.some((q) => Math.hypot(q.x - px, q.z - pz) < 16)) continue
      let lane = false
      for (let k = 0; k < towers.length; k++) {
        const a = towers[k - 1] || { x: 0, z: 0 },
          b = towers[k],
          f = (pz - a.z) / (b.z - a.z)
        if (f < 0 || f > 1) continue
        const c = mix(a.x, b.x, f)
        if (Math.min(Math.abs(px - c), Math.abs(px - c - [-4.4, -10.6, 13.5][k] * sin(PI * f))) < 5.2)
          lane = true
      }
      if (lane) continue
      const l = r(2.17, 11.8)
      spire(m, px, pz, l, r(0.78, 2.54), r(-0.24, 0.21), r(0, PI), j % 3 !== 0, 0, j % 3 === 0)
    }
    m.finish(all, mat)
  }
  return all
}
