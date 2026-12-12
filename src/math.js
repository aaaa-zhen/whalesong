import * as THREE from 'three'
export const PI = Math.PI,
  TAU = PI * 2,
  sin = Math.sin,
  cos = Math.cos
export const clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t))
export const mix = (a, b, t) => a + (b - a) * t
export function smooth(a, b, t) {
  t = clamp((t - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const ease = (k, dt) => 1 - Math.exp(-k * dt)
export const damp = (a, b, k, dt) => mix(a, b, ease(k, dt))
export const turn = (a, b) => Math.atan2(sin(b - a), cos(b - a))
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export function rng(seed) {
  return (a = 0, b = 1) => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return mix(a, b, ((t ^ (t >>> 14)) >>> 0) / 4294967296)
  }
}
export const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const rgb = (hex) => vec(((hex >>> 16) & 255) / 255, ((hex >>> 8) & 255) / 255, (hex & 255) / 255)
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material)
  parent.add(m)
  m.position.set(x, y, z)
  return m
}
export function geo(pos, indices, uv, colors, normals = true) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  if (indices) g.setIndex(indices)
  if (normals) g.computeVertexNormals()
  return g
}
export function grid(w, h, fn, flip = false) {
  const pos = [],
    uv = [],
    idx = [],
    colors = []
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) {
      const u = i / w,
        v = j / h,
        val = fn(u, v, i, j)
      pos.push(val[0], val[1], val[2])
      uv.push(u, v)
      if (val[3] !== undefined) colors.push(val[3], val[4], val[5])
      if (j && i) {
        const d = j * (w + 1) + i,
          c = d - 1,
          b = d - w - 1,
          a = b - 1
        if (flip) idx.push(a, c, b, b, c, d)
        else idx.push(a, b, c, c, b, d)
      }
    }
  return geo(pos, idx, uv, colors.length ? colors : null)
}
export function sample(points, t) {
  const p = clamp(t) * (points.length - 1),
    i = Math.min(points.length - 2, Math.floor(p)),
    f = p - i
  const a = points[Math.max(0, i - 1)],
    b = points[i],
    c = points[i + 1],
    d = points[Math.min(i + 2, points.length - 1)]
  return b + f * 0.5 * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
}
export function tube(parent, pts, radius, mat, segments = 16, sides = 6) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => vec(...p)))
  return mesh(parent, new THREE.TubeGeometry(c, segments, radius, sides), mat)
}
export const uniform = (value) => ({ value })
export const attr = (geo, name, arr, size) =>
  geo.setAttribute(name, new THREE.Float32BufferAttribute(arr, size))
export function textureFromCanvas(w, h, draw) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(el)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}
