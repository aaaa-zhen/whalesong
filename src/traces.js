import * as THREE from 'three'
import { cos, sin, rng, clamp, TAU, geo, mesh, attr } from './math.js'
import { height } from './dunes.js'
import { atmos } from './light.js'

function footprints(scene, u) {
  const N = 140,
    idx = []
  for (let i = 0; i < N; i++) {
    const v = i * 4
    idx.push(v, v + 1, v + 2, v + 2, v + 3, v)
  }
  const g = geo(new Float32Array(N * 12), idx, new Float32Array(N * 8), null, false)
  const pos = g.attributes.position
  attr(g, 'born', new Float32Array(N * 4), 1)
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `
      uniform float uTime;
      attribute float born;
      varying vec2 vUv;
      varying float alpha;
      void main(){
        vUv=uv;
        float v=born==0.?-100.:abs(born);
        alpha=(1.-smoothstep(2.1,10.8,uTime-v))*(born<.0?.29:1.);
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      ${atmos}
      varying vec2 vUv;
      varying float alpha;
      void main(){
        vec2 p=vUv*2.-1.;
        float radial=length(p*vec2(1.+.17*p.y,1.));
        float r=radial+(.5-n(vUv*9.))*.09;
        float lip=smoothstep(.49,.84,r)*(1.-smoothstep(.74,.93,r))*(.5+.5*p.y);
        float hollow=1.-smoothstep(.34,.85,r);
        gl_FragColor=vec4(mix(cDeep*.49,cLit,lip),(.382*hollow+.34*lip)*alpha);
      }`,
  })
  const strips = mesh(scene, g, mat)
  strips.frustumCulled = false
  let cursor = 0
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  function stamp(p, side, time, slide) {
    const { x, z } = p.pos,
      c = cos(p.yaw),
      s = sin(p.yaw)
    for (let i = 0; i < 4; i++) {
      const [a, b] = corners[i]
      const px = x + (0.125 * a + side * 0.117) * c + (0.22 + 0.21 * slide) * b * s
      const pz = z - (0.125 * a + side * 0.117) * s + (0.22 + 0.21 * slide) * b * c
      const k = cursor * 4 + i
      pos.setXYZ(k, px, height(px, pz) + 0.022, pz)
      g.attributes.uv.setXY(k, a * 0.5 + 0.5, b * 0.5 + 0.5)
      g.attributes.born.setX(k, slide > 0.38 ? -time : time)
    }
    cursor = (cursor + 1) % N
    for (const a of Object.values(g.attributes)) a.needsUpdate = true
  }
  function clear() {
    g.attributes.born.array.fill(0)
    g.attributes.born.needsUpdate = true
  }
  return { stamp, clear }
}
export function traces(scene, u) {
  const tracks = footprints(scene, u)
  const count = 470,
    r = rng(7632)
  const g = geo(new Float32Array(count * 3), null, null, null, false)
  const pos = g.attributes.position
  attr(g, 'details', new Float32Array(count * 4), 4)
  const det = g.attributes.details
  const pool = Array.from({ length: count }, () => ({
    time: 0,
    life: 0,
    dx: 0,
    dy: 0,
    dz: 0,
    r: 0,
    a: 0,
    k: 0,
  }))
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    depthWrite: false,
    transparent: true,
    vertexShader: `
      attribute vec4 details;
      varying vec4 f;
      uniform vec2 uViewport;
      void main(){
        f=details;
        vec4 v=viewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(uViewport.y*details.x/max(1.,-v.z),1.,215.);
      }`,
    fragmentShader: `
      ${atmos}
      varying vec4 f;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float z=1.-smoothstep(.0,1.,length(p));
        vec3 sand=mix(cHalf,cLit,.53+.34*f.w);
        float glow=step(1.5,f.z);
        vec3 tint=mix(sand,vec3(1.,.934,.568),glow);
        float f0=1.-smoothstep(.03,.72,abs(p.x)+abs(p.y));
        gl_FragColor=vec4(tint,f.y*mix(z*z,f0,glow));
      }`,
  })
  const cloud = new THREE.Points(g, mat)
  cloud.frustumCulled = false
  cloud.renderOrder = 4
  scene.add(cloud)
  let head = 0,
    last = 0,
    credit = 0,
    shimmers = 0
  function put(x, y, z, dx, dy, dz, size, alpha, life, kind) {
    const a = pool[head]
    a.dx = dx
    a.dy = dy
    a.dz = dz
    a.r = size
    a.a = alpha
    a.k = kind
    a.time = a.life = life
    pos.setXYZ(head, x, y, z)
    det.setXYZW(head, size, alpha, kind, r())
    head = (head + 1) % count
  }
  function spray(p, count, lift, spread) {
    const { x, y, z } = p.pos
    const s = sin(p.yaw),
      c = cos(p.yaw)
    for (let i = 0; i < count; i++) {
      const a = r(0, TAU),
        rad = r(0.071, spread),
        q = r(0.3, 1.95),
        k = i % 3 === 0 ? 0 : 1
      const dx = sin(a) * rad,
        dz = cos(a) * rad
      put(
        x + dx,
        y + 0.083,
        z + dz,
        dx * 4 - r(0.21, 0.96) + s * q,
        r(0.26, lift),
        dz * 4 + c * q,
        k ? r(0.024, 0.085) : r(0.38, 0.94),
        k ? r(0.56, 0.96) : r(0.17, 0.46),
        k ? r(0.24, 0.62) : r(0.51, 1.24),
        k,
      )
    }
  }
  function event(name, p, t) {
    const big = name === 'launch' || name === 'land'
    if (big || name === 'step' || name === 'jump') {
      spray(p, big ? 66 : name === 'jump' ? 31 : 12, big ? 3.1 : 1.56, big ? 0.44 : 0.215)
      if (name === 'step') tracks.stamp(p, p.left ? -1 : 1, t, p.slide)
      else if (big) for (const side of [-1, 1]) tracks.stamp(p, side, t, 0.1)
    }
    if (name === 'sing' || name === 'pickup' || name === 'tower') {
      const big = name === 'tower'
      for (let i = 0; i < (big ? 148 : 34); i++) {
        const angle = r(0, TAU),
          strength = r(1, big ? 7.2 : 2.4)
        put(
          p.pos.x,
          p.pos.y + 1,
          p.pos.z,
          cos(angle) * strength,
          r(-1, big ? 8 : 3.12),
          sin(angle) * strength,
          r(0.037, 0.12),
          0.95,
          r(0.72, big ? 3.7 : 1.44),
          2,
        )
      }
    }
  }
  function clear() {
    for (const a of pool) a.time = 0
    det.array.fill(0)
    det.needsUpdate = true
    tracks.clear()
  }
  function update(dt, t, p) {
    if (p.grounded && p.slide > 0.15) {
      credit += dt * p.speed * (5 + 12 * p.slide)
      const n = credit | 0
      credit -= n
      if (n) spray(p, n, 1.65, 0.24)
      if (t - last > 0.025) {
        tracks.stamp(p, p.left ? -1 : 1, t, 1)
        last = t
      }
    }
    if (p.glide > 0.47) {
      shimmers += dt * 53
      while (shimmers > 1) {
        const side = r() < 0.5 ? 1 : -1,
          off = side * r(0.91, 1.85) * p.glide
        put(
          p.pos.x + off * cos(p.yaw),
          p.pos.y + 0.96 + r(-0.173, 0.24),
          p.pos.z - off * sin(p.yaw),
          r(-0.41, 0.13),
          r(-0.31, 0.36),
          r(-0.22, 0.48),
          r(0.042, 0.112),
          0.92,
          r(0.48, 1.14),
          2,
        )
        shimmers--
      }
    }
    for (let i = 0; i < count; i++) {
      const a = pool[i]
      if (a.time <= 0) continue
      a.time -= dt
      const v = clamp(1 - a.time / a.life)
      if (a.k === 1) a.dy -= dt * 6.51
      if (a.k === 0) a.dx -= dt * 2.6
      if (a.k === 2) a.dy += dt * 0.55
      const x = pos.getX(i) + a.dx * dt,
        z = pos.getZ(i) + a.dz * dt
      let y = pos.getY(i) + a.dy * dt
      if (a.k === 0) y = Math.max(y, height(x, z) + 0.09)
      pos.setXYZ(i, x, y, z)
      det.setX(i, a.r * (a.k === 0 ? 0.35 + v * 2.9 : 1.13 - 0.71 * v))
      det.setY(i, a.a * (1 - v * v))
    }
    pos.needsUpdate = det.needsUpdate = true
  }
  return { event, update, clear }
}
