import * as THREE from 'three'
import { mesh, group, grid, vec, TAU, PI, sin, cos, mix, smooth, turn } from './math.js'
import { paint, ell } from './paint.js'
import { flare, hoop, motes, pillar } from './glow.js'
import { Mason, stoneMaterial, inlay, brass } from './stone.js'
import { observatory } from './tide-map.js'

// One curving, continuous fin surface tapers from the nose to the tail.
function ray(parent, u, index) {
  const body = group(parent)
  const color = [0x39ffe1, 0x6cbcff, 0xf0a3ff, 0xffaa68, 0xffffa6, 0x97ecff][index]
  const skin = paint(u, color, {
    glow: 0.47,
    shine: 0.27,
    double: true,
    rim: 0.59,
    wave: `float edge=abs(uv.x-.5)*2.;
      float phi=uTime*3.24-edge*2.65+uv.y*1.69+${(index * 1.47).toFixed(2)};
      p.y+=edge*edge*.76*sin(phi); p.x*=1.-.16*edge*abs(sin(phi));`,
    detail: `float edge=abs(vUv.x-.5)*2.;
      float spots=smoothstep(.77,.86,fnoise(vUv*vec2(39.,13.)));
      float comb=sin(vUv.y*17.+edge*7.+sin(edge*9.));
      col*=.47+.48*edge+.18*comb;
      col+=vec3(1.,.85,.49)*(.69*spots+.83*smoothstep(.88,.987,edge)+.72*smoothstep(.94,.99,comb));`,
  })
  const fin = grid(42, 20, (a, b) => {
    const x = (a - 0.5) * 2
    const l = Math.abs(x)
    const tip = l ** 1.19
    return [
      x * 1.88,
      0.27 * (1 - l) ** 3 * sin(b * PI) - 0.16 * l + 0.12 * tip,
      mix(-1.1 + 1.02 * tip, 1.37 - 0.96 * tip, b) - 0.23 * sin(l * PI),
    ]
  })
  mesh(body, fin, skin)
  const silk = paint(u, color, {
    double: true,
    rim: 0.47,
    glow: 1.1,
    wave: `
    p.x+=.36*uv.y*cos(9.*uv.y-uTime*4.);
    p.y+=.16*uv.y*sin(11.*uv.y-uTime*3.48);
  `,
  })
  for (const s of [-1, 1]) {
    const tail = grid(2, 25, (a, b) => [
      (a - 0.5) * (0.087 - 0.073 * b) + s * (0.09 + b * 0.27),
      0.08 + 0.24 * b,
      1.12 + 2.3 * b,
    ])
    mesh(body, tail, silk)
    ell(body, silk, s * 0.24, 0.03, -0.91, 0.079, 0.067, 0.09)
    const horn = grid(3, 10, (a, b) => [
      s * (0.27 + b * 0.16 + 0.18 * a * (1 - b)),
      0.21 * b ** 3,
      -0.69 - 0.79 * b,
    ])
    mesh(body, horn, silk)
  }
  const star = flare(body, 0, 0.29, -0.18, 3.68, 3.68, color, 1.1, 0.69)
  const radiance = flare(body, 0, 0.31, -0.07, 9.6, 9.6, color, 0.67)
  const beam = pillar(body, u, 0.08, 19, 6)
  const cloud = motes(body, u, 36, vec(0, -1.34, 0), 2.8, 4.7, 1, index + 111)
  return { body, star, radiance, beam, cloud }
}

function planetarium(zone, u) {
  const base = group(zone, observatory.x, 0, observatory.z)
  const material = stoneMaterial(u)
  const disc = new Mason()
  for (let k = 0; k < 48; k++) {
    const a = (TAU * k) / 48,
      b = a + TAU / 48
    disc.arc(0, 0.091, 0, 12.8, k % 4 ? 0.57 : 1.21, 0.152, a + 0.01, b - 0.01, 4, 0x354470, 0.21, true)
    disc.arc(0, 0.19, 0, 12.69, 0.061, 0.048, a + 0.01, b - 0.012, 4, inlay, 0.73, true)
    disc.arc(0, 0.083, 0, 8.74, 0.087, 0.07, a, b, 3, brass, 0.81, true)
    const w = k % 4 ? 0.34 : 0.84
    disc.diamond(11.36 * cos(a), 0.162, 11.36 * sin(a), w, 0.21, w, inlay, 0.49)
  }
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6
    disc.at(0, 0, 0, a)
    disc.block(0, 0.07, 5.89, 0.06, 0.091, 7.8, brass, 1, 0.03, 0.7)
    disc.diamond(0, 0.154, 7, 0.43, 0.13, 0.57, inlay, 1.4)
  }
  disc.finish(base, material, false)
  const arms = []
  for (let j = 0; j < 3; j++) {
    const g = group(base, 0, 8, 0)
    const band = new Mason()
    for (let k = 0; k < 12; k++) {
      const a = (TAU * k) / 12
      const r = 5.72 - j * 0.63
      band.arc(0, 0, 0, r, 0.109, 0.089, a, a + TAU / 12 - 0.036, 12, j % 2 ? 0x6efceb : inlay, 0.73)
      band.diamond(cos(a) * r, sin(a) * r, 0, 0.25, 0.47, 0.29, inlay, 0.92)
    }
    band.finish(g, material, false)
    arms.push(g)
  }
  const core = mesh(
    base,
    new THREE.OctahedronGeometry(1.02, 0),
    paint(u, 0x67f9ff, { glow: 1.24, rim: 0.76 }),
    0,
    8,
    0,
  )
  const glow = flare(base, 0, 8, 0, 19, 19, 0x5cffff, 1.12, 0.49)
  const shaft = pillar(base, u, 0, 56, 15)
  const fog = motes(base, u, 244, vec(), 9, 22, 1, 553)
  const halo = hoop(base, u, 0, 0.32, 0, 14, 0.016)
  halo.rotation.x = -PI * 0.5
  return (t, v, finale) => {
    const power = v.altar || v.complete ? 1 : 0.21 + v.marks.size * 0.071
    const lift = smooth(0.2, 6, finale)
    for (const [i, g] of arms.entries()) {
      g.rotation.set(
        0.52 * sin(i * 3.9 + t * 0.38) + i * 0.82,
        t * 0.26 - i * 0.86 + lift * 3,
        i * 0.43 + 0.32 * t,
      )
      g.position.y = 8 + lift * 23
      g.scale.setScalar(1 + lift * 2)
    }
    core.rotation.y = t * 0.9
    core.position.y = glow.position.y = 8 + lift * 23
    core.scale.set(0.59, 1.72, 0.59).multiplyScalar(0.51 + 0.66 * power)
    glow.material.uniforms.power.value = power * 1.7
    shaft.material.uniforms.power.value = power * 1.72
    halo.material.uniforms.amount.value = power
    fog.material.uniforms.power.value = power * 1.71
  }
}

// Star chart traced on the sky over the ice. Each discovery reveals a section.
// The last sung note sends the outline into the same orbit as the real whales.
function constellation(zone, u) {
  const root = group(zone, 0, 46, -425)
  const points = [
    [-76, 6],
    [-62, 19],
    [-39, 24],
    [-18, 23],
    [3, 18],
    [19, 15],
    [34, 6],
    [52, 1],
    [66, 16],
    [83, 18],
    [72, 1],
    [82, -14],
    [63, -11],
    [52, -5],
    [31, -6],
    [5, -14],
    [-6, -18],
    [-31, -16],
    [-54, -11],
    [-73, -4],
    [-29, -8],
    [-37, -27],
    [-14, -18],
    [-53, 7],
    [3, 27],
    [13, 27],
    [-68, 3],
    [-21, 7],
    [14, 1],
  ]
  const links = Array.from({ length: 20 }, (_, i) => [i, (i + 1) % 20])
  links.push(
    [3, 27],
    [2, 23],
    [20, 21],
    [21, 22],
    [22, 20],
    [17, 20],
    [4, 24],
    [24, 25],
    [25, 5],
    [26, 23],
    [23, 27],
    [27, 28],
    [28, 7],
    [23, 20],
    [27, 20],
    [28, 15],
  )
  const lines = new THREE.BufferGeometry()
  lines.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      links.flatMap(([a, b]) => [...points[a], 0, ...points[b], 0]),
      3,
    ),
  )
  const ink = new THREE.LineBasicMaterial({
    color: 0x8af7ff,
    transparent: true,
    opacity: 0.61,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  root.add(new THREE.LineSegments(lines, ink))
  const stars = points.map(([x, y], i) => {
    const size = i === 23 ? 16 : i % 3 ? 7.5 : 11
    return flare(root, x, y, 0, size, size, i === 23 ? 0xffff91 : 0x80ffff, 1.71, 0.91)
  })
  return (t, v, s) => {
    const n = Math.min(v.marks.size, 6)
    const rise = smooth(0.23, 10.9, s)
    const aspect = u.uViewport.value.x / u.uViewport.value.y
    const width = 0.47 + 0.53 * smooth(0.38, 1.28, aspect)
    root.position.x = smooth(0, 5, s) * u.uHero.value.x
    root.position.y = 46 + rise * 38 + 1.9 * sin(t * 0.34)
    root.position.z = -425 + rise * 28
    root.rotation.z = 0.049 * sin(t * 0.28)
    root.scale.setScalar((1 - rise * 0.45) * width)
    root.visible = n > 0
    lines.setDrawRange(0, Math.floor((links.length * n) / 6) * 2)
    ink.opacity = 0.48 + 0.42 * rise
    for (const [i, star] of stars.entries()) {
      star.visible = i < Math.ceil((n * points.length) / 6)
      star.material.uniforms.power.value = 1.61 + 0.36 * sin(i * 1.834 + 3.65 * t) + 0.58 * rise
    }
  }
}
export function starSpirits(zone, u, info) {
  const school = info.points.map((_, i) => ray(zone, u, i))
  const map = constellation(zone, u),
    clock = planetarium(zone, u)
  const target = vec()
  return (dt, t, hero, v, s) => {
    const p = hero.pos
    for (const [i, { body, star, radiance, beam, cloud }] of school.entries()) {
      const captured = v.marks.has(i)
      const selected = v.focus === i
      if (captured) {
        const j = [...v.marks].indexOf(i)
        const side = j % 2 ? 1 : -1
        const row = j >> 1
        const a = hero.yaw
        const turnOut = smooth(0.2, 6.1, s)
        const dx = side * (1.91 + row * 0.84 + 0.23 * cos(t * 2.1 + j) + turnOut * (6 + row * 4.3))
        const dz = -0.45 + row * 0.78 + sin(t * 1.62 + j) * 0.49 - turnOut * (8 + row * 3)
        target.set(
          p.x + cos(a) * dx + sin(a) * dz,
          p.y + 1.28 + 0.42 * row + 0.39 * sin(t * 2.31 + j) + turnOut * row * 2.2,
          p.z - sin(a) * dx + cos(a) * dz,
        )
        if (body.position.distanceTo(target) > 16) body.position.copy(target)
        body.position.lerp(target, 1 - Math.exp(-dt * 6.3))
        body.rotation.y += turn(body.rotation.y, a + 0.24 * cos(t * 2.14 + j)) * (1 - Math.exp(-dt * 5))
        body.scale.setScalar(0.33 + 0.47 * turnOut)
      } else {
        const q = v.points[i],
          dx = q.x - body.position.x,
          dz = q.z - body.position.z
        if (Math.hypot(dx, dz) > 0.001)
          body.rotation.y += turn(body.rotation.y, Math.atan2(-dx, -dz)) * (1 - Math.exp(-dt * 3))
        body.position.copy(q)
        body.scale.setScalar(1.26)
      }
      body.rotation.z = sin(1.72 * t + i) * 0.21
      body.rotation.x = 0.15 * sin(1.31 * t + i)
      beam.visible = !captured
      beam.material.uniforms.power.value = selected ? 1.77 : 0.49
      star.material.uniforms.power.value = 1.23 + 0.29 * cos(t * 2.1 + i)
      radiance.material.uniforms.power.value = captured ? 0.34 : selected ? 1.12 : 0.59
      cloud.visible = !captured
    }
    map(t, v, s)
    clock(t, v, s)
  }
}
