import * as THREE from 'three'
import { atmos } from './light.js'
import {
  mesh,
  group,
  vec,
  grid,
  attr,
  geo,
  uniform,
  rgb,
  rng,
  TAU,
  PI,
  cos,
  sin,
  smooth,
  dist,
} from './math.js'
import { flare, motes, hoop, pillar } from './glow.js'
import { paint, ell } from './paint.js'
import { Mason, stoneMaterial, brass, inlay } from './stone.js'
import { chapters } from './tide-map.js'
import { starSpirits } from './star-spirits.js'
import { lanterns as skyLights, escort } from './celebration.js'

// The layers of a flower open on different beats. Store the base and the
// unfurled surface together so all 26 curved petals move in one draw.
function flowerShape() {
  const closed = [],
    opened = [],
    uv = [],
    idx = [],
    seeds = []
  for (let j = 0; j < 3; j++) {
    const n = [11, 9, 6][j]
    for (let k = 0; k < n; k++) {
      const az = (TAU * k) / n + j * 0.23
      const len = [4.8, 4.15, 3.4][j] + 0.25 * cos(k * 4.3)
      const width = [1.76, 1.54, 1.38][j]
      for (let y = 0; y <= 14; y++)
        for (let x = 0; x <= 8; x++) {
          const s = x / 4 - 1,
            v = y / 14
          const bulge = Math.max(0, sin(PI * v)) ** 0.79
          const side = s * bulge * width * (1.14 - 0.41 * v)
          const edge = s * s * bulge
          const r = 0.12 + bulge * (1.82 - 0.335 * j) + 0.48 * v + 0.28 * v ** 5 - 0.63 * edge
          const h = len * v + 0.68 * j * v + 0.23 * edge
          const radius = 0.15 + v * len * (1 - j * 0.12)
          const flex =
            0.03 +
            v * (0.57 + 0.74 * j) +
            (0.38 + 0.29 * j) * v ** 4 -
            0.47 * bulge +
            0.48 * edge +
            0.12 * sin(k * 3.1) * v
          const point = (a, b) => [a * cos(az) - side * sin(az), b, a * sin(az) + side * cos(az)]
          const i = closed.length / 3
          closed.push(...point(r, h))
          opened.push(...point(radius, flex))
          uv.push(s, v)
          seeds.push(j, az)
          if (x && y) idx.push(i - 10, i - 1, i, i - 10, i, i - 9)
        }
    }
  }
  const g = geo(closed, idx, uv, null, false)
  attr(g, 'bloom', opened, 3)
  attr(g, 'petal', seeds, 2)
  g.boundingSphere = new THREE.Sphere(vec(0, 2, 0), 6.5)
  return g
}
function petalMat(u) {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, opening: uniform(0), petalLight: uniform(0) },
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 bloom;
      attribute vec2 petal;
      varying vec3 vPos; varying vec2 vUv; varying float layer;
      uniform float opening,uTime;
      void main(){
        vUv=uv;layer=petal.x;
        float f=smoothstep(.08*layer,.77+.093*layer,opening);
        vec3 p=mix(position,bloom,f);
        p.y+=.13*uv.y*sin(petal.y*2.+uTime*1.34)*(.32+f);
        vPos=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
      }`,
    fragmentShader: `
      ${atmos}
      varying vec3 vPos; varying vec2 vUv; varying float layer;
      uniform float petalLight,opening;
      void main(){
        vec3 N=normalize(cross(dFdx(vPos),dFdy(vPos)));
        vec3 V=normalize(cameraPosition-vPos);
        float s=abs(vUv.x),v=vUv.y;
        float rib=pow(abs(cos(12.*vUv.x+sin(5.*v)*.3)),17.);
        float rim=smoothstep(.91,.998,s)+smoothstep(.955,.99,v);
        vec3 hue=mix(vec3(.27,.07,.29),vec3(1.,.28,.38),smoothstep(.06,.68,v));
        hue=mix(hue,vec3(1.,.79,.67),smoothstep(.37,1.,v)+.09*layer);
        hue=mix(hue,vec3(1.,.67,.32),opening*(1.-v)*.9);
        hue+=.064*rib+.18*(1.-s)*v;
        float fill=.55+.34*sat(dot(N,uLight))+.18*N.y+.21*layer;
        vec3 col=hue*(fill+petalLight*.28)+vec3(.48,.21,.19)*rim;
        col+=vec3(1.,.32,.19)*.37*pow(1.-sat(dot(N,V)),1.92);
        gl_FragColor=vec4(mist(col,vPos),1.);
      }`,
  })
}
function lotusGarden(zone, u, info) {
  const shape = flowerShape(),
    r = rng(43213)
  const gold = paint(u, 0xffad3a, { glow: 0.89, rim: 0.65 })
  const cup = new Mason()
  for (let j = 0; j < 14; j++) {
    const a = (j * TAU) / 14
    cup.diamond(0.73 * cos(a), 1.3 + 0.16 * sin(j), 0.73 * sin(a), 0.16, 0.71, 0.16, inlay, 0.82)
  }
  const mat = stoneMaterial(u)
  const flowers = info.points.map(([x, z], i) => {
    const root = group(zone, x, 0.14, z)
    const petals = mesh(root, shape, petalMat(u))
    const corona = group(root)
    cup.finish(corona, mat, false)
    const gem = ell(corona, gold, 0, 1.18, 0, 0.79, 0.49, 0.79)
    const fire = flare(corona, 0, 1.92, 0, 13, 12, 0xffb748, 1.51, 0.49)
    const shaft = pillar(root, u, 3.6, 21, 8.3)
    const heart = group(root, 0, 6.39, 0)
    const diamond = mesh(heart, new THREE.OctahedronGeometry(1), gold)
    diamond.scale.set(0.34, 1.06, 0.34)
    const light = flare(heart, 0, 0.23, 0, 11, 11, 0xffcb77, 1.4, 0.68)
    const orbit = hoop(heart, u, 0, 0, 0, 1.5, 0.024)
    const sparks = motes(root, u, 105, vec(), 4, 12, 1, 24 + i)
    const rings = [5.3, 5.69, 11.82].map((size) => {
      const o = hoop(root, u, 0, 0.15, 0, size, 0.012)
      o.rotation.x = -PI / 2
      return o
    })
    return { root, petals, corona, gem, fire, shaft, heart, light, orbit, sparks, rings }
  })
  // Small floating pads and lanterns mark the windward banks of the lagoon.
  const pads = [],
    indices = [],
    colors = []
  const blot = (p, col) => {
    const c = rgb(col)
    pads.push(...p)
    colors.push(c.x, c.y, c.z)
    return pads.length / 3 - 1
  }
  const lanterns = new Mason()
  for (let i = 0; i < 210; i++) {
    const p = info.points[i % 5]
    const x = p[0] + r(8, 78) * (i % 2 ? 1 : -1),
      z = p[1] + r(-69, 67)
    const size = r(0.33, 1.16)
    for (let k = 0; k < 4; k++) {
      const a = r(0, TAU),
        w = size * r(0.38, 1.07)
      const dx = x + r(-2.2, 2.2),
        dz = z + r(-2.5, 2.5)
      const c = blot([dx, 0.039, dz], 0x086970)
      for (let j = 0; j <= 16; j++) {
        const t = a + (TAU * 0.923 * j) / 16
        const b = blot(
          [dx + cos(t) * w, 0.07 + 0.052 * cos(t * 4), dz + sin(t) * w],
          j % 2 ? 0x71b887 : 0x50b99c,
        )
        if (j) indices.push(c, b, b - 1)
      }
    }
    if (i % 2 === 0) {
      for (let k = 0; k < 8; k++) {
        const a = (TAU * k) / 8,
          f = 0.58 * size
        const c = blot([x, 0.12, z], 0xed3563)
        const b = blot([x + f * cos(a - 0.44), 0.38 * size, z + f * sin(a - 0.44)], 0xff6998)
        const d = blot([x + 1.23 * f * cos(a), 0.69 * size, z + 1.23 * f * sin(a)], 0xfff0c1)
        const e = blot([x + f * cos(a + 0.44), 0.38 * size, z + f * sin(a + 0.44)], 0xff8c7a)
        indices.push(c, b, d, c, d, e)
      }
    }
    if (i % 3 === 1) {
      lanterns.at(x, 0.1, z, 0, r(0.61, 1.31))
      lanterns.block(0, 0, 0, 0.86, 0.15, 0.86, 0x8c422c, 0.86)
      lanterns.block(0, 0.15, 0, 0.64, 0.87, 0.64, 0xff9d41, 0.97, 0.21, 0.83)
      lanterns.block(0, 1.02, 0, 0.68, 0.1, 0.68, brass, 0.93, 0.1, 0.29)
      flare(zone, x, 0.72, z, 5, 5, 0xff7c23, 0.9)
    }
  }
  mesh(
    zone,
    geo(pads, indices, null, colors),
    paint(u, 0xffffff, {
      colorize: true,
      double: true,
      glow: 0.22,
      rim: 0.12,
      wave: 'p.y+=.043*sin(p.x*1.42+uTime*1.69+p.z*.53);',
    }),
  )
  lanterns.finish(zone, mat, false)
  const release = skyLights(zone, u, info)
  return (dt, t, hero, v) => {
    release(t, v)
    flowers.forEach(
      ({ root, petals, corona, gem, fire, shaft, heart, light, orbit, sparks, rings }, i) => {
        const active = v.focus === i
        const open = v.marks.has(i) ? (v.lastMark === i ? smooth(0, 2.14, t - v.changedAt) : 1) : 0
        root.position.y = 0.19 + 0.12 * sin(t * 1.78 + i * 2.73)
        petals.material.uniforms.opening.value = open
        petals.material.uniforms.petalLight.value = active ? 0.93 : open
        petals.rotation.y = 0.097 * t + i * 0.56
        corona.visible = open > 0.15
        corona.scale.setScalar(0.32 + open * 0.68)
        gem.rotation.y = t
        fire.material.uniforms.power.value = open * (1.43 + 0.26 * sin(t * 2))
        shaft.material.uniforms.power.value = active ? 2.1 : 0.31 * open
        heart.visible = active || open > 0
        heart.position.y = 6.67 + 0.26 * sin(t * 1.93) + open * 8.1
        heart.rotation.y = t * 0.94
        heart.scale.setScalar(1 - 0.56 * open)
        orbit.rotation.y = -t * 0.62
        light.material.uniforms.power.value = 1.59 + 0.38 * cos(t * 3)
        sparks.material.uniforms.power.value = active ? 1.78 : 0.67 + open * 1.48
        for (let j = 0; j < rings.length; j++) {
          rings[j].rotation.z = t * (j % 2 ? 0.18 : -0.24)
          rings[j].material.uniforms.amount.value = active ? 0.94 : j === 2 ? 0 : open * 0.43
        }
      },
    )
  }
}

function windHarps(zone, u, info) {
  const copper = stoneMaterial(u)
  const arc = new Mason()
  for (let k = 0; k < 24; k++) {
    const a = (k * TAU) / 24,
      b = ((k + 1) * TAU) / 24
    arc.arc(
      0,
      0,
      0,
      8.86,
      k % 3 ? 0.32 : 0.68,
      0.41,
      a + 0.017,
      b - 0.017,
      5,
      k % 3 ? brass : 0x733d39,
      0.22,
    )
    arc.arc(0, 0, 0.15, 9.39, 0.089, 0.137, a, b - 0.011, 5, inlay, 0.66)
    const c = (a + b) / 2
    arc.diamond(8.86 * cos(c), 8.86 * sin(c), 0.26, 0.22, 0.56, 0.18, inlay, 0.98)
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = s * (8.94 + i * 0.97)
      const h = 3.4 - 0.37 * i
      arc.quad(
        [x, -0.31, 0],
        [x, 0.31, 0],
        [x + 3.7 * s, h + 0.49, 0],
        [x + 3 * s, h - 0.58, 0],
        i % 2 ? 0xd66b33 : inlay,
        0.38,
      )
      arc.diamond(x, -h * 0.67, 0, 0.31, h, 0.23, brass, 0.26)
    }
  }
  const silk = paint(u, 0xe96627, {
    double: true,
    rim: 0.29,
    glow: 0.32,
    wave: 'float v=uv.y;p.y+=v*1.43*sin(uTime*3.9-15.*v+.48*position.x);p.x+=v*.9*cos(9.*v-uTime*3.2);',
    detail: 'if(abs(vUv.x-.5)>.4 || abs(fract(vUv.y*3.7)-.5)<.08*(1.-vUv.y))col=vec3(1.,.86,.48);',
  })
  const cloth = grid(4, 50, (a, b) => [(a - 0.5) * (0.78 - 0.56 * b), -11 * b, 14 * b * b])
  const gates = info.points.map(([x, z, y], i) => {
    const prev = i ? info.points[i - 1] : [0, 0]
    const root = group(zone, x, y, z)
    root.rotation.y = Math.atan2(prev[0] - x, prev[1] - z)
    const frame = arc.finish(root, copper, false)
    const rings = [7.62, 8.16, 9.7].map((r, k) => hoop(root, u, 0, 0, 0, r, k === 1 ? 0.036 : 0.012))
    const wings = []
    for (const s of [-1, 1]) {
      mesh(root, cloth, silk, s * 10, -1.7, 0)
      mesh(root, cloth, silk, s * 11.25, -1.1, 0).scale.set(0.72, 0.76, 0.66)
      wings.push(flare(root, s * 8.55, 0, 0.39, 13, 12, 0xffb647, 1.39, 0.34))
    }
    const n = group(root)
    const pluck = new Mason()
    for (let a = -3; a <= 3; a++) {
      const j = a * 1.85
      pluck.block(
        j,
        -Math.sqrt(52 - j * j),
        0,
        0.024,
        2 * Math.sqrt(52 - j * j),
        0.024,
        inlay,
        1,
        0.12,
        0.83,
      )
      pluck.diamond(j, -0.69 * cos(a * 1.21), 0, 0.23, 0.53, 0.23, inlay, 1.21)
    }
    pluck.finish(n, copper, false)
    const heart = flare(root, 0, 0, 0.76, 12, 13, 0xffd271, 1, 0.54)
    const sparks = motes(root, u, 98, vec(0, -7, 0), 6.4, 14, 1, 56 + i)
    return { root, rings, wings, heart, n, sparks, frame }
  })
  const birds = escort(zone, u)
  return (dt, t, hero, v, finale) => {
    birds(t, hero, v, finale)
    gates.forEach(({ root, rings, wings, heart, n, sparks, frame }, i) => {
      const active = v.focus === i,
        hit = v.marks.has(i)
      const flash = v.lastMark === i ? 1 - smooth(0, 1.64, t - v.changedAt) : 0
      root.visible = dist(root.position, hero.pos) < 321
      const power = active ? 1.08 : hit ? 0.28 : 0.14
      for (let j = 0; j < 3; j++) {
        rings[j].rotation.z = t * (0.29 + 0.08 * j) * (j % 2 ? 1 : -1)
        rings[j].material.uniforms.amount.value = power + flash * 1.36
      }
      for (const w of wings) w.material.uniforms.power.value = power * 1.24 + flash
      frame.position.y = 0.12 * Math.sin(i + t)
      n.visible = !hit
      n.scale.y = 0.98 + 0.046 * cos(t * 2.16 + i)
      heart.material.uniforms.power.value = active
        ? (0.76 + 0.19 * cos(4.71 * t)) * smooth(4, 27, dist(root.position, hero.pos))
        : 0
      sparks.material.uniforms.power.value = power * 1.24 + flash
    })
  }
}
function guidance(zone, u, level) {
  // One draw for all the gold dust flowing toward the next destination.
  const seeds = [],
    r = rng(499)
  for (let i = 0; i < 178; i++) seeds.push(r(), r(-1, 1), r())
  const g = geo(seeds, null, null, null, false)
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...u, target: uniform(vec()), amount: uniform(0) },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform vec3 uHero,target;uniform vec2 uViewport;
      uniform float uTime,amount,uSea;
      varying float light;
      void main(){
        float f=fract(position.x+uTime*.047);
        vec3 offset=target-uHero; float d=max(.1,length(offset));
        vec3 side=vec3(offset.z,0.,-offset.x)/d;
        vec3 p=uHero+offset*f;
        p+=side*(.76*sin(f*11.+uTime*1.3)+position.y*1.26);
        p.y+=.59+.24*cos(uTime*1.52+f*19.)+position.z*.49;
        if(uSea==2.)p.y+=sin(f*3.14159)*2.6;
        vec4 local=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*local;
        gl_PointSize=clamp(uViewport.y*(.049+position.z*.104)/max(1.,-local.z),1.7,16.);
        light=(.41+.44*cos(uTime*3.84+position.y*36.))*(.41+.59*position.z);
        light*=amount*smoothstep(1.5,7.,f*d)*(1.-smoothstep(.86,.985,f));
      }`,
    fragmentShader: `
      varying float light;
      void main(){
        vec2 q=abs(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(1.,.83,.36,light*(1.-smoothstep(.0,1.,q.x+q.y)));
      }`,
  })
  const dust = new THREE.Points(g, mat)
  dust.frustumCulled = false
  zone.add(dust)
  return (v) => {
    dust.visible = !!v.target
    if (v.target) {
      mat.uniforms.target.value.copy(v.target)
      mat.uniforms.amount.value = v.focus >= 0 ? 1.67 : 0
    }
  }
}
export function signs(zone, u, level) {
  const details = [lotusGarden, windHarps, starSpirits][level](zone, u, chapters[level])
  const guide = guidance(zone, u, level)
  return (dt, t, hero, v, finale) => {
    details(dt, t, hero, v, finale)
    guide(v)
  }
}
