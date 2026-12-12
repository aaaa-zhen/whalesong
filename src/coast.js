import * as THREE from 'three'
import { TAU, PI, vec, mesh, group, geo, grid, rgb, rng, sin, cos, clamp, mix, dist } from './math.js'
import { atmos, shadowGL } from './light.js'
import { chapters, observatory } from './tide-map.js'
import { Mason, stoneMaterial, brass, inlay } from './stone.js'
import { flare } from './glow.js'

// Batch the faceted islands, vegetation and crystal formations by material.
// A lit edge on the upper terraces keeps their silhouettes readable in mist.
function landscapeMaterial(u) {
  return new THREE.ShaderMaterial({
    uniforms: u,
    vertexColors: true,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 vPos,vColor;
      varying vec2 vTint;
      uniform float uTime;
      void main(){
        vColor=color;
        vTint=uv;
        vPos=position;
        if(uv.y>.5){
          vPos.x+=.22*uv.y*sin(position.x*.66+position.y*.79+uTime*1.3);
          vPos.z+=.13*uv.y*sin(position.y*1.23+position.z*.8-uTime*1.24);
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
      }`,
    fragmentShader: `
      ${atmos}
      ${shadowGL}
      varying vec3 vPos,vColor;
      varying vec2 vTint;
      void main(){
        vec3 nrm=normalize(cross(dFdx(vPos),dFdy(vPos)));
        vec3 V=normalize(cameraPosition-vPos);
        float nl=sat(dot(nrm,uLight));
        float lit=smoothstep(-.13,.74,dot(nrm,uLight));
        float ambient=.45+.24*nrm.y;
        vec3 light=mix(cAmbient*.79,cEdge,lit);
        vec2 p=vec2(dot(vPos.xz,vec2(.474,.88)),vPos.y-.058*vPos.x);
        float bands=fnoise(p*vec2(.12,1.4)+fnoise(p*.124));
        float fleck=fnoise(p*vec2(1.33,.71)+.26*bands);
        vec3 tex=vColor*(.82+.22*bands+.16*fleck);
        vec3 col=tex*(light*(.73+.49*nl)+ambient*.43);
        if(vTint.y<.5)col+=cAmbient*pow(fleck,7.)*.14;
        float rim=pow(1.-sat(dot(nrm,V)),3.);
        col+=cEdge*(.084*lit+.153*rim);
        if(uSea>2.5){
          float shine=pow(sat(dot(reflect(-V,nrm),uLight)),14.);
          col+=cAccent*(.21*rim+.43*shine+smoothstep(.79,.93,bands)*.096);
        }
        col+=vTint.x*vColor;
        col*=1.-.29*occlusion(vPos+nrm*.18);
        col+=cAccent*echoAt(vPos)*.5;
        col=mist(col,vPos);
        gl_FragColor=vec4(mix(col,mix(cHaze,cHorizon,.54),smoothstep(191.,574.,distance(cameraPosition,vPos))*.71),1.);
      }`,
  })
}
function forms(r) {
  const pos = [],
    idx = [],
    tint = [],
    uv = []
  function shape(
    x,
    y,
    z,
    w,
    h,
    d,
    rings,
    colors,
    n = 9,
    lean = 0,
    glow = 0,
    sway = 0,
    rough = 0.16,
    bend = 0,
  ) {
    const start = pos.length / 3,
      yaw = r(0, TAU)
    const keys = Array.from({ length: n }, () => r(1 - rough, 1 + rough))
    for (let j = 0; j < rings.length; j++) {
      const [v, sc] = rings[j]
      const base = rgb(colors[j] ?? colors.at(-1))
      for (let k = 0; k < n; k++) {
        const radius = keys[k] * sc * r(1 - rough * 0.29, 1 + rough * 0.29)
        const a = (TAU * k) / n + yaw
        const amp = radius * cos(a),
          b = radius * sin(a)
        pos.push(x + w * amp + lean * v, y + v * h, z + d * b + bend * v)
        const g = r(0.91, 1.09)
        tint.push(base.x * g, base.y * g, base.z * g)
        uv.push(glow, sway)
        if (j) {
          const a = start + (j - 1) * n + k,
            b = start + (j - 1) * n + ((k + 1) % n)
          idx.push(a, a + n, b, b, a + n, b + n)
        }
      }
    }
  }
  function finish(zone, mat, shadow) {
    if (!pos.length) return
    const obj = mesh(zone, geo(pos, idx, uv, tint, false), mat)
    if (shadow) obj.layers.enable(1)
  }
  return { shape, finish }
}

function fallsMaterial(u) {
  return new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 vPos; varying vec2 vUv;
      uniform float uTime;
      void main(){
        vUv=uv; vPos=position;
        vPos.x+=uv.y*uv.y*(sin(12.*uv.y-uTime*1.75)*.69-2.7);
        gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
      }`,
    fragmentShader: `
      ${atmos}
      varying vec3 vPos; varying vec2 vUv;
      void main(){
        float f=fnoise(vUv*vec2(27.,5.)-uTime*vec2(.034,1.64));
        float lines=fnoise(vec2(vUv.x*84.,vUv.y*2.-uTime*1.39));
        float a=smoothstep(.02,.22,vUv.x)*(1.-smoothstep(.78,.97,vUv.x));
        a*=1.-smoothstep(.39,1.,vUv.y+.12*f);
        vec3 col=mix(vec3(.25,.79,.94),vec3(1.,.98,.91),f*.43+lines*.65);
        gl_FragColor=vec4(mist(col,vPos),a*(.51+.45*lines));
      }`,
  })
}

export function coast(zone, u, level) {
  const r = rng(71531 + level * 131)
  const terrain = landscapeMaterial(u),
    near = forms(r),
    distant = forms(r)
  const blocks = []
  const route = [vec(), ...chapters[level].points.map(([x, z, y]) => vec(x, y, z))]
  if (level === 2) route.push(observatory)
  const architecture = new Mason(),
    stone = stoneMaterial(u),
    spray = fallsMaterial(u)
  const rotors = []
  const colors = [
    [0x112437, 0x17344c, 0x40546a, 0x5c797a, 0x2d8075, 0x60b69b],
    [0x342c53, 0x544068, 0x805872, 0xb87968, 0x9d985a, 0xd9bc5d],
    [0x101936, 0x192654, 0x283774, 0x474f83, 0xa4bee0, 0xe2fdff],
  ][level]
  // A jagged panorama with gaps for the moon, not a repeating wall.
  for (let j = 0; j < 147; j++) {
    const a = (TAU * j) / 147
    const x = cos(a) * r(317, 559),
      z = -301 + sin(a) * r(506, 743)
    const h = r(24, 130) * (0.68 + 0.39 * sin(6 * a + 4.7) ** 2)
    const w = r(12, 63)
    const profile =
      level === 2
        ? [
            [0, 1.42],
            [0.48, 0.85],
            [0.71, 0.48],
            [0.96, 0.11],
            [1, 0],
          ]
        : [
            [0, 1.16],
            [0.31, 0.91],
            [0.78, 0.76],
            [0.94, 0.56],
            [0.978, 0.46],
            [1, 0],
          ]
    distant.shape(x, 0, z, w, h, w * 0.91, profile, colors, 10, r(-0.27, 0.28) * h, 0, 0, 0.44)
  }
  function tree(x, y, z, size, amber = false) {
    const bend = r(-1.7, 1.7) * size
    near.shape(
      x,
      y - 0.16,
      z,
      0.26 * size,
      size * 3.43,
      0.28 * size,
      [
        [0, 1.29],
        [0.6, 0.7],
        [1, 0.18],
      ],
      [0x261f37, 0x472736, 0x70444a],
      6,
      bend,
    )
    const leaves = amber
      ? [0x933c36, 0xe87836, 0xffca4a, 0xffe186]
      : [0x78264a, 0xe26488, 0xffa69d, 0xffd8c2]
    for (let j = 0; j < 5; j++) {
      const a = j * 2.41
      const f = (j === 0 ? 0 : r(0.6, 1.75)) * size,
        l = r(0.71, 1.39) * size
      const xx = f * cos(a),
        zz = f * sin(a)
      const h = (j === 0 ? 3.66 : r(1.89, 3.31)) * size
      near.shape(
        x + bend * 0.46,
        y + size * 1.36,
        z,
        0.12 * size,
        h - size * 1.36,
        0.12 * size,
        [
          [0, 1],
          [1, 0.34],
        ],
        [0x452634, 0x452539],
        4,
        bend * 0.54 + xx,
        0,
        0,
        0.16,
        zz,
      )
      near.shape(
        x + bend + xx,
        y + h - 0.58 * l,
        z + zz,
        l * 1.63,
        l * 1.58,
        l * 1.46,
        [
          [0, 0.26],
          [0.33, 1],
          [0.77, 0.88],
          [1, 0],
        ],
        leaves,
        9,
        0.21 * l,
        0.21,
        1,
        0.34,
      )
    }
  }
  function waterfall(x, y, z, w, side) {
    const g = grid(12, 32, (a, b) => [
      x + side * (w + 0.7) + side * b * 2.74,
      y + 0.28 - b * (y + 2),
      z + (a - 0.5) * (w * 0.72 + 1.6) * (1 + 0.63 * b),
    ])
    mesh(zone, g, spray)
    const front = grid(8, 32, (a, b) => [
      x + (a - 0.5) * w * 0.65,
      y + 0.34 - b * (y + 1),
      z + w * 0.95 + 2.7 * b,
    ])
    mesh(zone, front, spray)
  }
  function spindle(x, y, z, size) {
    const hub = group(zone, x, y + size * 6.3, z)
    hub.scale.setScalar(size)
    const rotor = new Mason()
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6
      rotor.arc(0, 0, 0, 4.12, 0.084, 0.22, a, a + TAU / 6, 8, brass, 0.41)
      const pt = (r, angle, zz) => rotor.pt(cos(angle) * r, sin(angle) * r, zz)
      rotor.quad(
        pt(0.36, a, 0.13),
        pt(4.12, a - 0.048, 0.21),
        pt(3.92, a + 0.42, -0.31),
        pt(1.32, a + 0.21, -0.23),
        i % 2 ? 0xc94a2b : 0xffb345,
        0.42,
      )
      rotor.quad(
        pt(3.39, a - 0.044, 0.226),
        pt(3.55, a - 0.044, 0.226),
        pt(3.5, a + 0.39, -0.27),
        pt(3.3, a + 0.39, -0.27),
        inlay,
        0.5,
      )
    }
    rotor.diamond(0, 0, 0, 1.12, 1.37, 1.12, inlay, 0.62)
    rotor.finish(hub, stone, false)
    rotors.push(hub)
    architecture.at(x, y, z - 0.54, 0, size)
    architecture.obelisk(0, -0.39, 0, 6.55, 1.26, false, false)
  }
  function needle(x, y, z, width, h) {
    const lean = r(-0.37, 0.37) * h
    near.shape(
      x,
      y,
      z,
      width,
      h,
      width * 0.91,
      [
        [0, 1.14],
        [0.16, 1],
        [0.77, 0.83],
        [0.87, 0.73],
        [1, 0],
      ],
      [0x11204a, 0x25336c, 0x4271b0, 0x83caff, 0xb9fff8],
      6,
      lean,
      0.24,
      0,
      0.12,
    )
  }
  function island(x, z, w, h, hero = false) {
    if (level === 2) {
      for (let j = 0; j < 7; j++) {
        const a = j * 2.4
        needle(
          x + cos(a) * w * r(0.2, 0.82),
          0,
          z + sin(a) * w * r(0.2, 0.82),
          w * r(0.17, 0.44),
          h * r(0.27, 1.16),
        )
      }
      blocks.push({ x, z, r: w * 0.9, top: h })
      return
    }
    const cloud = level === 1
    const bottom = cloud ? r(3, 16) : 0
    const y = bottom + h
    const profile = cloud
      ? [
          [0, 0.07],
          [0.22, 0.39],
          [0.72, 0.85],
          [0.926, 1],
          [0.984, 0.92],
          [1, 0],
        ]
      : [
          [0, 1.12],
          [0.38, 0.93],
          [0.83, 0.89],
          [0.951, 0.83],
          [0.992, 0.66],
          [1, 0],
        ]
    near.shape(x, bottom, z, w, h, w * 0.9, profile, colors, 13, 0, 0.06, 0, 0.22)
    blocks.push({ x, z, r: w * 1.06, top: y + 2.5 })
    if (cloud && h > 17 && (hero || r() < 0.25)) waterfall(x, y, z, w, -Math.sign(x))
    for (let j = 0; j < (hero ? 4 : 1); j++) {
      const a = (j * TAU) / 4 + 1.3
      const tx = x + cos(a) * 0.43 * w,
        tz = z + sin(a) * 0.44 * w
      tree(tx, y - 0.041 * h, tz, r(0.66, 1.33) * clamp(w * 0.13, 0.6, 2.4), cloud)
    }
    if (cloud && hero) spindle(x, y - 0.05, z, clamp(w * 0.14, 0.91, 2.66))
    else if (hero) {
      architecture.at(x, y - 0.31, z, 0, clamp(w * 0.16, 0.81, 2.56))
      architecture.obelisk(0, 0, 0, 5.2, 1.34)
      for (const s of [-1, 1]) {
        architecture.arc(
          0,
          5.6,
          0,
          2.1,
          0.18,
          0.11,
          s > 0 ? 0 : PI,
          s > 0 ? PI * 0.76 : PI * 1.76,
          20,
          brass,
          0.27,
        )
      }
      const g = clamp(w * 0.16, 0.81, 2.56)
      flare(zone, x, y + 5.37 * g, z, 5 * g, 5 * g, 0xffac43, 0.92, 0.48)
    }
  }
  // Place the detail islands on the outside of the bends, leaving the entire
  // intended flight line clear, including the camera's following distance.
  function clearance(p) {
    let closest = Infinity
    for (let j = 1; j < route.length; j++) {
      const a = route[j - 1],
        b = route[j],
        dx = b.x - a.x,
        dz = b.z - a.z
      const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))
      closest = Math.min(closest, Math.hypot(p.x - mix(a.x, b.x, t), p.z - mix(a.z, b.z, t)))
    }
    return closest
  }
  if (level < 2) {
    for (let j = 1; j < route.length; j++) {
      for (const s of [-1, 1]) {
        const p = route[j - 1],
          q = route[j]
        const k = s > 0 ? 0.62 : 0.34
        const x = mix(p.x, q.x, k) + r(39, 57) * s,
          z = mix(p.z, q.z, k)
        const w = r(7, 14)
        if (clearance({ x, z }) > w + 16) island(x, z, w, level === 0 ? r(3.4, 12) : r(18, 38), true)
      }
    }
  }
  for (let i = 0; i < 94; i++) {
    const z = r(-777, 94),
      x = r(-285, 285)
    const w = r(4, 23)
    if (level === 2 ? Math.hypot(x, z + 185) < 217 + w : clearance({ x, z }) < w + 63) continue
    if (blocks.some((p) => dist(p, { x, z }) < p.r + w * 0.69)) continue
    island(x, z, w, level === 2 ? r(11, 51) : r(5, 67))
  }
  if (level === 2) {
    for (let i = 0; i < 32; i++) {
      const a = (TAU * i) / 32
      const x = cos(a) * r(194, 227),
        z = -193 + sin(a) * r(211, 243)
      island(x, z, r(3.5, 7), r(12, 36))
    }
    for (let i = 0; i < 49; i++) {
      const x = r(-157, 157),
        z = r(-388, -9)
      if (clearance({ x, z }) < 22 || Math.hypot(x, z + 192) < 31) continue
      for (let j = 0; j < 4; j++)
        needle(x + r(-1.74, 1.74), 0, z + r(-1.05, 1.06), r(0.31, 0.68), r(0.9, 4.6))
    }
  }
  if (architecture.pos.length) architecture.finish(zone, stone)
  near.finish(zone, terrain, true)
  distant.finish(zone, terrain, false)
  const animate = (dt, t) => {
    for (const [j, hub] of rotors.entries()) hub.rotation.z = t * (0.43 + 0.12 * sin(j * 9.81)) + j
  }
  animate.blocks = blocks
  return animate
}
