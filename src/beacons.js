import * as THREE from 'three'
import { ground, height, towers } from './dunes.js'
import {
  mesh,
  vec,
  uniform,
  cos,
  sin,
  TAU,
  PI,
  rng,
  group,
  dist,
  grid,
  clamp,
  damp,
  mix,
  smooth,
} from './math.js'
import { Mason, stoneMaterial, deep, slate, brass, inlay } from './stone.js'
import { flare, motes, pillar, hoop } from './glow.js'
import { paint } from './paint.js'

function gate(scene, u, mat, p, blocks, index) {
  const root = group(scene, p.x, p.y, p.z)
  root.rotation.y = p.heading
  const r = rng(753 + index)
  const base = new Mason(),
    rotor = new Mason(),
    inner = new Mason()
  const scale = 1 + index * 0.111
  root.scale.setScalar(scale)
  const cy = 9.5,
    R = 7.56
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = (8.41 + i * 1.24) * s,
        z = -1.623 * i - 0.07,
        h = [10.5, 7.93, 5.94][i],
        w = [1.86, 1.39, 1.05][i]
      base.at(x, 0, z, 0, 1, s * 0.026)
      base.obelisk(0, -2.4, 0, h + 2.4, w, false, i === 0)
      base.block(0, -10, 0, w * 1.2, 8, w * 1.18, deep)
      blocks.push({
        x: p.x + (x * cos(p.heading) + z * sin(p.heading)) * scale,
        z: p.z + (z * cos(p.heading) - x * sin(p.heading)) * scale,
        r: w * 0.6 * scale,
        top: p.y + h * scale,
      })
    }
    base.at()
    base.diamond(s * 8.71, 12.39, -0.08, 0.74, 1.86, 0.74, inlay, 0.43)
    base.arc(
      0,
      cy,
      0,
      R + 1.5,
      0.29,
      0.39,
      s === 1 ? -0.1 : PI - 0.74,
      s === 1 ? 0.74 : PI + 0.1,
      18,
      brass,
      0.29,
    )
    for (let i = 0; i < 4; i++) {
      const a = 0.26 + i * 0.126,
        x = s * cos(a) * (R + 1.64),
        y = cy + sin(a) * (R + 1.64)
      base.diamond(x, y, 0, 0.32, 0.82, 0.39, brass, 0.39)
    }
  }
  // A circle of displaced keystones leaves an unobstructed threshold below.
  const units = 16 + index * 2
  for (let j = 0; j < units; j++) {
    const a = (j * TAU) / units,
      b = ((j + 1) * TAU) / units
    const gap = j % 4 === 0 ? 0.046 : 0.014
    const rad = R + r(-0.06, 0.077)
    rotor.arc(0, 0, 0, rad, j % 4 === 0 ? 1.46 : 1.13, 1.16, a + gap, b - 0.014, 7, j % 3 ? slate : deep)
    for (const z of [-0.616, 0.616]) {
      rotor.arc(0, 0, z, rad + 0.34, 0.102, 0.07, a + gap, b - 0.037, 7, brass, 0.27)
      rotor.arc(0, 0, z, rad - 0.26, 0.047, 0.084, a + gap, b - 0.026, 7, brass, 0.39)
      rotor.diamond(cos((a + b) * 0.5) * rad, sin((a + b) * 0.5) * rad, z, 0.22, 0.37, 0.18, inlay, 0.73)
    }
  }
  for (let i = 0; i < 3; i++) {
    inner.arc(
      0,
      0,
      0,
      R - 1 - 0.154 * i,
      i === 0 ? 0.15 : 0.049,
      0.155,
      0.0,
      TAU,
      96,
      i === 0 ? brass : inlay,
      i === 2 ? 0.87 : 0.26,
    )
  }
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU,
      r = R - 1.66
    inner.diamond(
      cos(a) * r,
      sin(a) * r,
      0,
      i % 3 ? 0.114 : 0.28,
      i % 3 ? 0.224 : 0.64,
      0.156,
      inlay,
      0.38,
    )
  }
  const center = group(root, 0, cy, 0)
  const ring = rotor.finish(center, mat)
  const iris = inner.finish(center, mat)
  const heart = group(center)
  const jewel = new Mason()
  jewel.diamond(0, 0, 0, 1.38, 3.9, 1.38, brass, 0.48)
  for (let j = 0; j < 4; j++) {
    jewel.at(0, 0, 0, (j * PI) / 2)
    jewel.diamond(0, 0, 0.49, 0.66, 2.24, 0.56, inlay, 1.31)
  }
  jewel.at()
  jewel.diamond(0, -2.6, 0, 0.32, 0.82, 0.32, inlay, 1.17)
  jewel.diamond(0, 2.57, 0, 0.29, 0.7, 0.29, inlay, 0.94)
  jewel.finish(heart, mat, false)
  const source = flare(heart, 0, 0.12, 1.1, 14, 16, 0xffaf34, 1.46, 0.49)
  const aura = flare(center, 0, 0, 1.5, 32, 32, 0xffa336, 0.72)
  const line = hoop(center, u, 0, 0, 0.65, R - 1.18, 0.011)
  const star = hoop(center, u, 0, 0, 0.67, 2.61, 0.018)
  const ray = pillar(root, u, cy, 23, 8.31)
  const dust = motes(root, u, 213, vec(0, -2, 0), 5.1, 22, 1, index + 10)
  base.finish(root, mat)
  let energy = 0
  const update = (dt, t, current, age) => {
    const lit = index < current,
      active = index === current
    const k = lit ? 1 : active ? 0.63 : 0.055
    energy = damp(energy, k, 2.4, dt)
    if (t < 0.15) energy = k
    const flash = lit && index === current - 1 ? Math.pow(1 - clamp(age / 4.73), 2) : 0
    const rise = lit ? 1 - flash : 0
    center.position.y = cy + 0.19 * sin(t * 0.86 + index) + rise * 2.49
    ring.rotation.z = t * 0.019 + index * 0.35 + rise * 1.61
    iris.rotation.z = -0.15 * t - rise * 4
    iris.rotation.y = rise * PI + flash * 0.27
    star.rotation.x = rise * PI * 0.5
    line.rotation.z = -0.33 * t
    heart.rotation.y = t * 0.64 + rise * TAU
    heart.position.y = 0.43 * sin(t * 1.26 + index) - 1.6 * flash + rise * 6.79
    heart.scale.setScalar(0.77 + energy * 0.52 + flash * 0.71 - rise * 0.62)
    source.material.uniforms.power.value = energy * (1.28 + 0.18 * cos(2.19 * t)) + flash * 1.74
    aura.material.uniforms.power.value = energy * 0.52 + flash * 0.36
    star.material.uniforms.amount.value = energy
    line.material.uniforms.amount.value = energy
    const passing = lit && index === current - 1 ? smooth(1, 2.2, age) * (1 - smooth(2.96, 3.91, age)) : 0
    source.material.uniforms.power.value *= 1 - passing * 0.59
    aura.material.uniforms.power.value *= 1 - passing * 0.89
    ray.material.uniforms.power.value =
      ((lit ? 0.25 : energy * 1.63) + flash * 1.94) * (1 - 0.97 * passing)
    dust.material.uniforms.power.value = energy * 1.52 + flash * 1.71
  }
  return { root, update }
}

function circleOnSand(parent, u, p, r, kind = 0) {
  const g = grid(112, 3, (a, v) => {
    const x = cos(TAU * a) * (r + v * 0.22),
      z = sin(TAU * a) * (r + v * 0.22)
    return [x, height(p.x + x, p.z + z) - p.y + 0.12, z]
  })
  const m = new THREE.ShaderMaterial({
    uniforms: { ...u, amount: uniform(1) },
    side: THREE.DoubleSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec2 vUv;uniform float amount,uTime;
      void main(){
        float f=fract(vUv.x*32.-uTime*.52);
        float v=1.-smoothstep(.0,.45,abs(vUv.y-.5));
        gl_FragColor=vec4(1.,.68,.28,amount*v*(.4+.6*smoothstep(.11,.21,f)));
      }`,
  })
  return mesh(parent, g, m)
}
export const route = [{ x: 0, z: 0 }, ...towers]
export function routePoint(i, t, side = 0) {
  const p = route[i],
    q = route[i + 1]
  const curve = [-4.4, -10.6, 13.5][i]
  return ground(mix(p.x, q.x, t) + curve * sin(PI * t) + side, mix(p.z, q.z, t))
}
export function beacons(scene, u, blocks) {
  const mat = stoneMaterial(u)
  const gates = towers.map((p, i) => gate(scene, u, mat, p, blocks, i))
  const thresholds = towers.map((p) => {
    const center = group(scene, p.x, p.y, p.z)
    return [circleOnSand(center, u, p, 9.24), circleOnSand(center, u, p, 9.63)]
  })
  function update(dt, t, hero, current, age) {
    for (let i = 0; i < gates.length; i++) {
      gates[i].update(dt, t, current, age)
      const d = dist(hero.pos, towers[i])
      const strength = current === i ? 1 - smooth(16, 47, d) : 0
      const a = thresholds[i]
      a[0].material.uniforms.amount.value = strength
      a[1].material.uniforms.amount.value = strength * 0.57
    }
  }
  return { gates, update }
}

// Short sonic compass. The notes march over the actual relief, including hills
// higher than the player, then disperse before they reach the next tower.
export function compass(scene, u) {
  const group1 = group(scene)
  const nodes = [],
    rings = []
  const gems = paint(u, 0xffcd52, { glow: 1.91 })
  const gemShape = new THREE.OctahedronGeometry(1)
  for (let i = 0; i < 26; i++) {
    const q = group(group1)
    const gem = mesh(q, gemShape, gems)
    gem.scale.set(0.071, 0.162, 0.071)
    flare(q, 0, 0, 0, 1.92, 1.92, 0xffbb34, 0.8, 0.47)
    nodes.push(q)
  }
  const burst = group(scene)
  for (let i = 0; i < 3; i++) {
    const m = hoop(burst, u, 0, 0, 0, 1, 0.008 + 0.003 * i)
    rings.push(m)
    m.rotation.x = PI / 2 + [-0.14, 0.15, 0][i]
    m.rotation.y = 0.19 * i
  }
  const wave = flare(burst, 0, 0.34, 0, 5, 4, 0xffcc67, 0.69, 0.39)
  let life = 15,
    hasTarget = false
  function ping(pos, target, aerial = false) {
    life = 0
    burst.position.copy(pos)
    burst.position.y += 1.13
    u.uEcho.value.set(pos.x, pos.y + 0.57, pos.z, 0)
    hasTarget = !!target
    if (!hasTarget) return
    const d = dist(pos, target)
    for (let i = 0; i < nodes.length; i++) {
      const f = ((i + 1) / 27) * Math.min(1, 80 / Math.max(1, d))
      const p = ground(mix(pos.x, target.x, f), mix(pos.z, target.z, f))
      p.y += 0.79 + Math.max(0, (pos.y - p.y) * (1 - f * 4)) * clamp(1 - f * 6) + 0.58 * sin(f * TAU)
      if (aerial) p.y = mix(pos.y + 1.2, target.y, f) + 0.61 * sin(PI * f)
      const n = nodes[i]
      n.position.copy(p)
      n.userData.y = p.y
    }
  }
  function update(dt, t) {
    life += dt
    u.uEcho.value.w = life * 23
    burst.visible = life < 2.2
    wave.material.uniforms.power.value = Math.max(0, 1 - life * 1.86) * 1.15
    for (let i = 0; i < rings.length; i++) {
      const v = life - i * 0.15
      const ring = rings[i]
      ring.visible = v > 0 && v < 1.9
      ring.scale.setScalar(0.31 + Math.max(v, 0) * (11 - i * 3.81))
      ring.material.uniforms.amount.value = 0.95 * (1 - smooth(0.07, 1.61, v))
    }
    group1.visible = hasTarget && life < 6
    if (group1.visible)
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i],
          v = life - i * 0.043
        n.visible = v > 0 && v < 4.68
        const k = smooth(0, 0.18, v) * (1 - smooth(2.62, 4.61, v))
        n.scale.setScalar(k * (0.83 + 0.24 * cos(4.1 * t - i * 0.98)))
        n.position.y = n.userData.y + 0.21 * sin(v * 3.71) + 0.51 * smooth(2.62, 4.41, v)
        n.rotation.y = t
      }
  }
  return { ping, update }
}

export const feathers = [
  [0, 0.186],
  [0, 0.436],
  [0, 0.724],
  [1, 0.138],
  [1, 0.347],
  [1, 0.626],
  [1, 0.821],
  [2, 0.109],
  [2, 0.246],
  [2, 0.458],
  [2, 0.657],
  [2, 0.863],
]
export function currents(scene, u, onCollect) {
  const list = [],
    winds = []
  const wingMat = paint(u, 0xffffff, {
    double: true,
    glow: 0.75,
    rim: 0.39,
    detail: `
    col=mix(vec3(.13,.76,.69),vec3(.76,1.,.94),vUv.y);
    if(vUv.y>.81||vUv.x<.11)col=vec3(1.,.84,.28);
  `,
  })
  const gemMat = paint(u, 0xffdc6a, { glow: 1.03 })
  const octa = new THREE.OctahedronGeometry(1)
  for (let i = 0; i < feathers.length; i++) {
    const pt = routePoint(...feathers[i])
    const root = group(scene, pt.x, pt.y, pt.z)
    const bird = group(root, 0, 1.68, 0)
    const center = mesh(bird, octa, gemMat)
    center.scale.set(0.134, 0.391, 0.124)
    const wings = []
    for (let s of [-1, 1]) {
      const wing = grid(8, 13, (a, b) => {
        const edge = sin(b * PI) ** 0.67,
          blade = a * edge * 0.366
        return [
          s * (0.027 + b * 0.75 - 0.4 * blade),
          b * 0.433 - blade - 0.06 + 0.066 * sin(b * PI),
          blade + 0.196 * sin(b * PI),
        ]
      })
      wings.push(mesh(bird, wing, wingMat))
    }
    const aura = flare(bird, 0, 0.064, 0.135, 4.6, 4.6, 0xffc557, 0.88, 0.74)
    flare(bird, 0, 0.1, 0.21, 2, 2, 0x5affe6, 0.7)
    const cloud = motes(root, u, 26, vec(), 1.18, 3.26, 1, 43 + i)
    list.push({ pt, root, bird, cloud, aura, wings, age: 3 })
  }
  const streamMat = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform float uTime;
      void main(){
        float v=vUv.x,s=1.-abs(vUv.y*2.-1.);
        float a=.5+.5*sin(9.*v-uTime*4.);
        gl_FragColor=vec4(1.,.897,.61,s*(1.-v)*(.24+.57*a));
      }`,
  })
  for (const [stage, t] of [
    [0, 0.436],
    [1, 0.347],
    [1, 0.68],
    [2, 0.109],
    [2, 0.39],
    [2, 0.657],
    [2, 0.878],
  ]) {
    const pt = routePoint(stage, t)
    const root = group(scene, pt.x, pt.y, pt.z),
      twist = group(root)
    circleOnSand(root, u, pt, 3.86)
    motes(root, u, 99, vec(0, -1, 0), 3.59, 12, 1, stage * 61)
    for (let i = 0; i < 4; i++) {
      const blade = grid(63, 3, (s, v) => {
        const a = PI * 0.5 * i + TAU * s * 0.94
        const radius = (3.21 + 0.96 * s) * (0.967 + 0.011 * v)
        return [cos(a) * radius, 9.82 * s + v * 0.294 - 0.15, sin(a) * radius]
      })
      mesh(twist, blade, streamMat)
    }
    const beam = pillar(root, u, -0.76, 13, 5)
    beam.material.uniforms.power.value = 0.41
    winds.push({ pt, root, twist, wait: 0 })
  }
  function update(dt, t, hero, collection, active) {
    for (let i = 0; i < list.length; i++) {
      const item = list[i],
        { root, bird, pt, wings, aura } = item
      const d = dist(hero.pos, pt)
      const found = collection.has(i)
      if (active && !found && d < 3.46 && Math.abs(pt.y + 2.4 - hero.pos.y) < 6.96) {
        collection.add(i)
        item.age = 0
        hero.boost = Math.max(hero.boost, 1.7)
        onCollect(i)
      }
      item.age += dt
      root.visible = active && (!found || item.age < 1.03) && d < 125
      if (!root.visible) continue
      const rise = found ? item.age : 0
      bird.position.y = 1.76 + 0.34 * sin(t * 2.01 + i * 4) + rise * 4.4
      bird.rotation.y = 0.41 * sin(t * 0.97 + i) + rise * 6
      bird.scale.setScalar((1 - smooth(0.27, 0.95, rise)) * (1 + 0.037 * Math.min(d, 35)))
      wings[0].rotation.z = sin(t * 4.6 + i) * 0.42
      wings[1].rotation.z = -wings[0].rotation.z
      aura.material.uniforms.power.value = 0.64 + 0.26 * sin(t * 2.8 + i) + rise * 2.1
      item.cloud.material.uniforms.power.value = 1 + rise * 4.26
    }
    for (const k of winds) {
      const d = dist(hero.pos, k.pt)
      k.wait = Math.max(0, k.wait - dt)
      k.root.visible = active && d < 138
      k.twist.rotation.y = t * 1.89
      if (active && d < 4.01 && hero.pos.y < k.pt.y + 5.62 && k.wait <= 0 && hero.updraft <= 0) {
        hero.launch(15.4)
        k.wait = 5
      }
    }
  }
  return { update, list, winds }
}
