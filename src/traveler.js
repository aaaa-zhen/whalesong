import {
  clamp,
  mix,
  smooth,
  vec,
  grid,
  group,
  mesh,
  tube,
  textureFromCanvas,
  cos,
  sin,
  PI,
  TAU,
  sample,
} from './math.js'
import { shadow } from './light.js'
import { paint, ell, band, spindle, loop, joinSeam } from './paint.js'
import { height } from './dunes.js'

const sqPositive = (x) => Math.max(0, x) ** 2
const dyes = {
  tide: {
    cape: ['#154659', '#227c86', '#12828b', '#0e4054'],
    ribbon: ['#036471', '#4cdcca', '#2bb9b2', '#146379'],
    ink: '#0e3848', braid: '#67cabb', glint: '#adfff0',
    cloth: 0x09636a, knot: 0xf56a24, jewel: 0x33ffe9,
  },
  coral: {
    cape: ['#702544', '#c63d4d', '#b43546', '#521933'],
    ribbon: ['#8f2646', '#ff8c6b', '#ed554c', '#aa2846'],
    ink: '#461733', braid: '#ffb189', glint: '#ffdbb8',
    cloth: 0x972e40, knot: 0x156678, jewel: 0xffab60,
  },
  amber: {
    cape: ['#8c4025', '#ec9b3f', '#cc6323', '#723227'],
    ribbon: ['#b74a22', '#ffda76', '#ffab3d', '#c25824'],
    ink: '#562945', braid: '#b3f1d8', glint: '#ffffb0',
    cloth: 0xa75026, knot: 0x145769, jewel: 0x80ffeb,
  },
}
function textile(isCape, dye) {
  const h = isCape ? 512 : 120,
    w = 1536
  return textureFromCanvas(w, h, (c) => {
    const gradient = c.createLinearGradient(0, 0, 0, h)
    const colors = isCape ? dye.cape : dye.ribbon
    colors.forEach((k, i) => gradient.addColorStop(i / 3, k))
    c.fillStyle = gradient
    c.fillRect(0, 0, w, h)
    const gold = '#ffe799',
      bronze = '#d88638',
      ink = dye.ink,
      ivory = '#fff7ce'
    function line(color, weight, ...points) {
      c.beginPath()
      c.moveTo(...points[0])
      for (const v of points.slice(1)) c.lineTo(...v)
      c.strokeStyle = color
      c.lineWidth = weight
      c.stroke()
    }
    function diamond(x, y, a, b, k) {
      c.beginPath()
      c.moveTo(x, y - b)
      c.lineTo(x + a, y)
      c.lineTo(x, y + b)
      c.lineTo(x - a, y)
      c.closePath()
      c.fillStyle = k
      c.fill()
    }
    if (isCape) {
      c.fillStyle = ink
      c.fillRect(0, h - 106, w, 92)
      for (let x = 0; x <= w; x += 96) {
        line(gold, 5, [x - 48, h - 104], [x, h - 68], [x + 48, h - 104])
        line(gold, 6, [x - 48, h - 70], [x, h - 34], [x + 48, h - 70])
        diamond(x, h - 51, 9, 8, ivory)
        diamond(x + 48, h - 76, 15, 23, bronze)
        diamond(x + 48, h - 76, 10, 18, gold)
        line(dye.braid, 4, [x - 24, h - 144], [x, h - 118], [x + 24, h - 144])
      }
      for (let x = 0; x <= w; x += w / 2) {
        for (const s of [-1, 1]) {
          line(ink, 22, [x + s * 50, 0], [x + s * 153, 200], [x, 387])
          line(gold, 7, [x + s * 50, 0], [x + s * 153, 200], [x, 387])
          line('#ffda78', 4, [x + s * 99, 0], [x + s * 165, 167], [x + s * 245, 195], [x + s * 275, 129])
          line(ink, 12, [x + s * 35, 0], [x + s * 120, 192], [x, 348])
          diamond(x + s * 150, 277, 11, 31, gold)
        }
        c.beginPath()
        c.arc(x, 178, 81, 0, TAU)
        c.fillStyle = ink
        c.fill()
        c.strokeStyle = gold
        c.lineWidth = 10
        c.stroke()
        diamond(x, 176, 41, 131, gold)
        diamond(x, 176, 74, 28, gold)
        diamond(x, 176, 19, 55, bronze)
        diamond(x, 176, 13, 32, ivory)
      }
      line(gold, 9, [0, h - 106], [w, h - 106])
      line(gold, 23, [0, h - 12], [w, h - 12])
      line(bronze, 5, [0, h - 28], [w, h - 28])
    } else {
      for (const y of [9, h - 9]) line(gold, 7, [0, y], [w, y])
      for (let i = 0; i < 16; i++) {
        const x = i * 96
        if (i % 3 === 0) {
          diamond(x, h / 2, 40, 34, ink)
          diamond(x, h / 2, 32, 26, gold)
          diamond(x, h / 2, 15, 16, ink)
        } else {
          diamond(x, h / 2, 11, 9, ivory)
          line(dye.glint, 3, [x - 34, h / 2], [x + 34, h / 2])
        }
      }
    }
  })
}

function headModel(parent, m) {
  const head = group(parent, 0, 1.206, -0.035)
  ell(head, m.fur, 0, 0.005, -0.01, 0.254, 0.227, 0.218)
  ell(head, m.snow, 0, -0.067, -0.105, 0.223, 0.15, 0.151)
  ell(head, m.snow, 0, -0.05, -0.21, 0.098, 0.063, 0.069)
  ell(head, m.ink, 0, -0.038, -0.273, 0.035, 0.022, 0.021)
  for (const s of [-1, 1])
    tube(
      head,
      [
        [0, -0.054, -0.278],
        [s * 0.014, -0.077, -0.274],
        [s * 0.031, -0.081, -0.267],
        [s * 0.045, -0.074, -0.263],
      ],
      0.0037,
      m.ink,
      9,
      5,
    )
  const ears = [],
    eyes = []
  for (const side of [-1, 1]) {
    const eye = group(head, side * 0.116, 0.002, -0.201)
    eye.rotation.y = -side * 0.4
    ell(eye, m.ink, 0, 0, 0, 0.036, 0.049, 0.022)
    ell(eye, m.shine, side * 0.008, 0.016, -0.02, 0.011, 0.011, 0.005)
    eyes.push(eye)
    for (let i = 0; i < 2; i++)
      ell(
        head,
        m.blushMark,
        side * (0.15 + i * 0.03),
        -0.056,
        -0.201 + i * 0.017,
        0.009,
        0.018,
        0.008,
      ).rotation.z = -side * 0.55
    for (let i = 0; i < 3; i++) {
      const tuft = spindle(
        head,
        m.snow,
        [0.02, 0.064, 0.053, 0.024, 0.002],
        0.147,
        [0, 0.026 * side, 0.074 * side],
        [0, 0.038, 0.082],
        0.85,
        8,
        12,
      )
      tuft.position.set(side * (0.173 + i * 0.004), -0.134 + i * 0.039, -0.05 + i * 0.047)
      tuft.rotation.z = -side * (1.04 - i * 0.14)
    }
    const ear = group(head, 0.147 * side, 0.129, 0.008)
    ears.push(ear)
    const shape = [0.048, 0.084, 0.093, 0.083, 0.065, 0.041, 0.011, 0.0007]
    const curve = [0.0, 0.012 * side, 0.035 * side, 0.057 * side],
      depth = [0.0, 0.01, 0.053, 0.092]
    spindle(ear, m.ear, shape, 0.509, curve, depth, 0.64, 28, 18)
    const inner = grid(
      10,
      19,
      (a, v) => {
        const t = 0.086 + 0.792 * v,
          rad = sample(shape, t),
          phi = (a - 0.5) * 1.82 * Math.pow(sin(PI * v), 0.32)
        return [
          sample(curve, t) + rad * sin(phi),
          0.509 * t,
          sample(depth, t) - 0.002 - rad * cos(phi) * 0.64,
        ]
      },
      true,
    )
    mesh(ear, inner, m.blush)
    if (side === -1) {
      const hoop = loop(ear, m.gold, -0.096, 0.137, 0.021, 0.048, 0.008)
      hoop.rotation.y = 0.66
      ell(ear, m.gem, -0.118, 0.059, 0.021, 0.018, 0.037, 0.018)
    }
  }
  for (let i = -1; i <= 1; i++) {
    const lock = spindle(
      head,
      m.snow,
      [0.01, 0.064, 0.072, 0.042, 0.001],
      0.213,
      [0, -0.019, -0.072],
      [0, 0.006, 0.087],
      1,
      12,
      12,
    )
    lock.position.set(0.058 * i, 0.066, -0.015)
    lock.rotation.z = 0.24 + i * 0.14
  }
  const star = ell(head, m.gold, 0, 0.108, -0.196, 0.028, 0.049, 0.009)
  star.rotation.x = 0.35
  for (let i = 0; i < 6; i++) {
    const tuft = spindle(
      head,
      m.fur,
      [0.005, 0.051, 0.065, 0.038, 0.003],
      0.167,
      [0, 0.008, -0.018],
      [0, 0.018, 0.041],
      0.78,
      10,
      10,
    )
    tuft.position.set((i - 2.5) * 0.056, -0.019, 0.153 - 0.016 * Math.abs(i - 2.5))
    tuft.rotation.x = PI - 0.29
  }
  return { head, eyes, ears }
}

// A chain of inextensible strips. Every segment receives the wind in world
// space and follows the attachment point with progressively more lag.
function streamers(parent, anchor, mat) {
  const count = 42,
    cols = 4
  const ribbons = []
  for (let j = 0; j < 2; j++) {
    const cloth = grid(count, cols, (u, v) => [u, v, 0])
    const silk = mesh(parent, cloth, mat)
    silk.frustumCulled = false
    silk.layers.enable(1)
    ribbons.push({ cloth, chain: Array.from({ length: count + 1 }, () => vec()) })
  }
  const attachment = vec(),
    tangent = vec(),
    dir = vec(),
    normal = vec(),
    side = vec(),
    up = vec(0, 1, 0)
  return (t, dt, run, yaw, fly, slide, size) => {
    anchor.getWorldPosition(attachment)
    const backX = sin(yaw),
      backZ = cos(yaw)
    for (let b = 0; b < 2; b++) {
      const { cloth, chain } = ribbons[b],
        attr = cloth.attributes.position
      const snap = chain[0].distanceToSquared(attachment) > 2.25
      const length = (b ? 1.87 : 2.62) * size,
        segment = length / count
      const windX = -(0.97 - 0.54 * run) + backX * run * 1.51
      const windZ = 0.314 + backZ * (0.14 + run * 1.57)
      chain[0].copy(attachment)
      for (let i = 0; i <= count; i++) {
        const k = i / count,
          phase = t * (3.5 + run * 0.84) - k * 10.2 + b * 0.93
        const lift =
          0.43 * sin(phase) + 0.221 * sin(1.41 * phase + 1.72 * k) + 0.12 * sin(2.19 * t - 3.2 * k)
        const force = 1 - smooth(0.02, 0.27, k)
        dir
          .set(
            windX + 0.129 * sin(phase * 0.67) + 0.56 * force * backX,
            lift - (b ? 0.263 : 0.099) + run * 0.131 + slide * 0.4 - fly * 0.3 + 0.13 * force,
            windZ + 0.143 * cos(phase * 0.84) + 0.71 * force * backZ,
          )
          .normalize()
        const pt = chain[i]
        if (i > 0) {
          const last = chain[i - 1]
          tangent.subVectors(pt, last)
          if (snap) tangent.copy(dir)
          else
            tangent
              .normalize()
              .lerp(dir, 1 - Math.exp(-dt * (36 - 14 * k)))
              .normalize()
          pt.copy(last).addScaledVector(tangent, segment)
          const floor = height(pt.x, pt.z) + 0.123
          if (pt.y < floor) pt.y = Math.min(last.y + segment, floor)
        } else tangent.copy(dir)
        const twist = 0.17 + 0.83 * sin(k * 6.9 - 2.97 * t + b * 0.814) + 0.15 * cos(phase)
        side.crossVectors(up, tangent).normalize()
        normal.crossVectors(tangent, side).multiplyScalar(cos(twist)).addScaledVector(side, sin(twist))
        for (let j = 0; j <= cols; j++) {
          const f = j * 0.5 - 1,
            w = (b ? 0.059 : 0.087) * (0.54 + 0.46 * smooth(0.0, 0.19, k)) * size
          const h = smooth(0.934, 1, k) * 0.091 * (Math.abs(f) - 1) * size
          const curl = 0.018 * f * f * size
          attr.setXYZ(
            j * (count + 1) + i,
            pt.x + normal.x * w * f + tangent.x * h + side.x * curl,
            pt.y + normal.y * w * f + tangent.y * h,
            pt.z + normal.z * w * f + tangent.z * h + side.z * curl,
          )
        }
      }
      attr.needsUpdate = true
      cloth.computeVertexNormals()
    }
  }
}

export function traveler(scene, u, costume = 'tide') {
  const root = group(scene),
    body = group(root),
    torso = group(body)
  const dye = (c, o) => paint(u, c, { soft: 0.72, weather: 0.63, ...o })
  const fabric = dyes[costume]
  const weathering = { value: 0 }
  const weave = (cape) => ({
    text: textile(cape, fabric),
    double: true,
    uniformData: { weathering },
    detail: 'col=mix(col,vec3(.67,.59,.52),weathering*.38);',
  })
  const m = {
    fur: dye(0xffe8c7, { rim: 0.9, glow: 0.14 }),
    snow: dye(0xfff6da, { glow: 0.22, rim: 0.85 }),
    gold: dye(0xffba49, { shine: 0.8, rim: 0.6, glow: 0.22 }),
    shine: dye(0xffeed6, { glow: 1 }),
    cloth: dye(fabric.cloth),
    red: dye(fabric.knot, { glow: 0.1 }),
    blushMark: dye(0xf56a24, { glow: 0.1 }),
    pants: dye(0x382643),
    ink: dye(0x100f26, { rim: 0.15 }),
    leather: dye(0x553334),
    blush: dye(0xe58363, { double: true }),
    gem: dye(fabric.jewel, { glow: 0.77 }),
    ear: dye(0xffffff, {
      rim: 0.74,
      glow: 0.17,
      detail: `
      col=mix(vec3(1.,.884,.711),vec3(.093,.146,.206),smoothstep(.698,.72,vUv.y+.022*cos(vUv.x*19.)));
      if(abs(vUv.y-.608+.01*cos(vUv.x*6.28))<.026)col=vec3(1.,.54,.13);`,
    }),
    cape: dye(0xffffff, { ...weave(true), glow: 0.28 }),
    silk: dye(0xffffff, { ...weave(false), glow: 0.37, rim: 0.48 }),
  }
  for (const cloth of [m.cape, m.silk])
    cloth.fragmentShader = 'uniform float weathering;\n' + cloth.fragmentShader
  const { head, eyes, ears } = headModel(torso, m)
  if (costume === 'amber') {
    head.scale.setScalar(1.13)
    head.position.y += 0.052
    for (const ear of ears) ear.scale.y = 0.77
  }
  ell(body, m.pants, 0, 0.54, 0, 0.21, 0.184, 0.149)
  ell(torso, m.cloth, 0, 0.78, 0, 0.21, 0.303, 0.155)
  const feet = [],
    arms = []
  for (let side of [-1, 1]) {
    const limb = group(body, side * 0.113, 0.503, 0)
    ell(limb, m.pants, 0, -0.101, 0, 0.091, 0.166, 0.089)
    const knee = group(limb, 0, -0.211, 0)
    band(knee, m.leather, 0, -0.108, 0, 0.066, 0.053, 0.188)
    band(knee, m.gold, 0, -0.064, 0, 0.076, 0.074, 0.034)
    const foot = group(knee, 0, -0.211, 0)
    ell(foot, m.ink, 0, 0, -0.039, 0.073, 0.078, 0.132)
    ell(foot, m.leather, 0, 0.024, -0.095, 0.071, 0.059, 0.094)
    band(foot, m.gold, 0, 0.049, 0, 0.064, 0.067, 0.015)
    feet.push({ limb, knee, foot, side })
    const arm = group(torso, 0.203 * side, 0.908, 0)
    ell(arm, m.cloth, 0, -0.133, 0, 0.079, 0.16, 0.086)
    const paw = group(arm, 0, -0.233, 0)
    band(paw, m.leather, 0, -0.053, 0, 0.062, 0.052, 0.143)
    band(paw, m.gold, 0, -0.1, 0, 0.059, 0.056, 0.029)
    ell(paw, m.snow, 0, -0.148, 0, 0.059, 0.075, 0.052)
    arms.push({ arm, paw, side })
  }
  const cape = spindle(
    torso,
    m.cape,
    [0.421, 0.358, 0.306, 0.234, 0.133],
    0.523,
    [0, 0],
    [0.07, 0.038, 0, 0],
    0.78,
    18,
    56,
    (x, y, z, a, v) => [x, y - (1 - v) * (0.041 * cos(a * TAU * 5) + 0.05 * cos(a * TAU)), z],
  )
  cape.position.y = 0.512
  const clothAttr = cape.geometry.attributes.position,
    rest = clothAttr.array.slice()
  const tail = group(body, 0, 0.464, 0.104)
  spindle(
    tail,
    m.fur,
    [0.02, 0.105, 0.127, 0.118, 0.081, 0.028, 0.001],
    0.55,
    [0, 0.02, 0.06, 0.046],
    [0, -0.014, -0.058, -0.16],
    0.86,
  )
  tail.rotation.x = 1.82
  for (let i = 0; i < 3; i++) {
    const ring = loop(
      torso,
      i === 0 ? m.gold : m.red,
      0,
      1.002 + i * 0.035,
      0.006,
      0.22 - i * 0.01,
      i === 0 ? 0.019 : 0.049,
    )
    ring.scale.y = 0.86
    ring.rotation.set(PI / 2 + i * 0.072, 0, i * 0.16 - 0.2)
  }
  ell(torso, m.red, -0.106, 1.048, 0.181, 0.084, 0.069, 0.071)
  const pin = group(torso, -0.122, 1.062, 0.242)
  loop(pin, m.gold, 0, 0, 0, 0.049, 0.011)
  ell(pin, m.gem, 0, 0, 0, 0.035, 0.039, 0.021)
  const fan = glider(body, u, costume)
  // Streamer vertices already live in world space. Hide their independent
  // container together with the body during the crossing and the final cut.
  const ribbons = group(scene)
  const flow = streamers(ribbons, pin, m.silk)
  function visible(on) {
    root.visible = ribbons.visible = on
  }
  shadow(root)
  function animate(t, dt, p) {
    const sit = clamp(p.sit || 0)
    const aged = clamp(p.ageing || 0)
    weathering.value = aged
    m.fur.uniforms.base.value.set(1, 0.91 + 0.055 * aged, 0.78 + 0.155 * aged)
    const speed = p.speed || 0,
      run = clamp(speed / 6.7),
      fly = p.glide || 0,
      yaw = p.yaw || 0
    const air = p.air || 0,
      stride = p.stride || 0,
      call = p.call || 0
    const slide = p.slide * (1 - air),
      drive = run * (1 - air) * (1 - 0.92 * slide),
      idle = sin(t * 2.26)
    root.position.copy(p.pos)
    root.rotation.y = yaw
    body.position.y =
      0.011 * idle - 0.057 * drive * cos(2 * stride) + 0.064 * air - (p.land || 0) * 0.113 - 0.077 * slide
    torso.rotation.x = -0.154 * run - 0.223 * fly + 0.135 * call + idle * 0.014 - aged * 0.14
    torso.position.z = -torso.rotation.x * 0.532
    torso.rotation.z = sin(stride) * 0.064 * drive - (p.lean || 0) * 0.22
    torso.rotation.y = sin(stride) * 0.093 * drive + slide * 0.45
    head.rotation.set(
      0.024 + 0.043 * sin(t * 1.72) - torso.rotation.x * 0.65 + 0.32 * call - 0.15 * aged + (p.gaze || 0),
      (1 - run) * (0.207 * sin(t * 0.69) + 0.085 * sin(t * 1.2)) -
        0.09 * sin(stride) * drive -
        0.38 * slide + (p.look || 0),
      0.058 * sin(t * 1.43),
    )
    tail.rotation.x = 1.92 + 0.21 * sin(2.2 * t) + drive * 0.31 * sin(2 * stride) - fly * 0.43 - 0.36 * sit
    tail.rotation.z = -0.53 - 0.42 * sin(t * 2.1) - run * 0.22 * sin(stride)
    const blink = 1 - 0.94 * Math.pow(Math.max(0, cos(t * 1.76)), 350)
    for (let i = 0; i < 2; i++) {
      const { limb, knee, foot, side: s } = feet[i]
      eyes[i].scale.y = blink
      const beat = stride + i * PI
      const twitch = Math.pow(Math.max(0, cos(1.6 * t + i * 3.7)), 19)
      ears[i].rotation.set(
        0.11 +
          run * 0.322 +
          0.049 * sin(t * 3.6 + i) +
          drive * 0.22 * cos(2 * stride - 0.45) +
          fly * 0.27 +
          0.24 * twitch + 0.46 * aged,
        s * 0.28,
        -s * (0.226 + sin(t * 2.71 + i) * 0.05 + 0.31 * fly + 0.17 * twitch - 0.19 * call),
      )
      const { arm, paw } = arms[i]
      arm.rotation.z =
        s * (0.19 + 0.047 * sin(t * 1.91 + i) + 0.21 * drive + 0.72 * slide + 1.23 * air + 0.64 * call)
      arm.rotation.x = 0.75 * sin(beat) * drive - 0.22 * air + s * slide * 0.68
      paw.rotation.x = 0.19 + drive * 0.43
      // Solve the two leg bones against a planted sole. The shortened
      // stance on steep downslopes gradually turns into a carve.
      const zFoot = 0.311 * sin(beat) * drive + s * 0.207 * slide
      const under =
        height(
          p.pos.x + s * 0.112 * cos(yaw) + zFoot * sin(yaw),
          p.pos.z - s * 0.112 * sin(yaw) + zFoot * cos(yaw),
        ) - p.pos.y
      const swing = drive * sqPositive(sin(beat - 0.94))
      const h =
        0.082 +
        clamp(under, -0.16, 0.16) * (1 - air) +
        drive * (0.088 + 0.09 * -cos(beat)) +
        0.142 * swing
      const hip = 0.493 + clamp(under, -0.074, 0.074) * (1 - air) - 0.011 * idle
      const drop = Math.max(0.075, body.position.y + hip - h)
      const flex = Math.acos(clamp(Math.hypot(zFoot, drop) / 0.422, 0, 1))
      const bearing = Math.atan2(-zFoot, drop)
      limb.position.y = hip
      limb.rotation.x = mix(bearing + flex, 0.22 + s * 0.4 - fly * 0.37, air)
      knee.rotation.x = mix(-2 * flex, -(0.78 + 0.33 * s), air)
      foot.rotation.x =
        -(limb.rotation.x + knee.rotation.x) * 0.82 - 0.64 * swing - 0.42 * air + 0.12 * slide
      if (sit) {
        limb.rotation.x = mix(limb.rotation.x, 1.63, sit)
        knee.rotation.x = mix(knee.rotation.x, -0.65, sit)
        foot.rotation.x = mix(foot.rotation.x, -0.51, sit)
        arm.rotation.x = mix(arm.rotation.x, 0.46, sit)
      }
    }
    body.position.y -= 0.16 * sit
    for (let i = 0; i < clothAttr.count; i++) {
      const v = 1 - ((i / 57) | 0) / 18,
        a = ((i % 57) / 56) * TAU
      const wind =
        sin(a * 5 + t * 3.25 + v * 2.6) * 0.026 +
        cos(a * 3 - t * 2.6) * 0.032 +
        drive * 0.048 * sin(stride * 2 + a)
      const f = v * v,
        lift = (run * 0.45 + 0.53 * fly) * (0.4 + 0.4 * cos(a))
      clothAttr.setXYZ(
        i,
        rest[i * 3] + f * (sin(a) * wind - 0.06 - 0.025 * sin(t * 3)),
        rest[i * 3 + 1] + f * (wind * 0.76 + lift * 0.29),
        rest[i * 3 + 2] + f * (0.045 + wind * cos(a) + lift * 0.36),
      )
    }
    clothAttr.needsUpdate = true
    cape.geometry.computeVertexNormals()
    joinSeam(cape.geometry, 56, 18)
    fan(t, fly, p.lean || 0, p.power, p.beat)
    flow(t, dt, run, yaw, fly, slide, root.scale.x)
  }
  return { root, animate, visible }
}

// Fan of individually hinged, foil-edged sail feathers.
function glider(parent, u, costume) {
  const wings = []
  const colors = {
    tide: 'vec3(.024,.185,.267),vec3(.08,.787,.775)',
    coral: 'vec3(.29,.046,.15),vec3(.985,.37,.26)',
    amber: 'vec3(.32,.11,.09),vec3(1.,.66,.12)',
  }
  const feather = paint(u, 0xffffff, {
    double: true,
    rim: 0.67,
    glow: 0.33,
    shine: 0.24,
    detail: `
    vec2 p=vUv;
    float edge=abs(p.x-.5);
    col=mix(${colors[costume]},smoothstep(.06,.78,p.y));
    col=mix(col,vec3(.91,.99,.8),smoothstep(.61,.95,p.y)*.96);
    float tip=smoothstep(.856,.877,p.y+.09*edge);
    float chine=1.-smoothstep(.007,.036,abs(p.x-.48));
    float line=1.-smoothstep(.008,.018,abs(p.y-.66-.16*edge));
    float border=smoothstep(.438,.469,edge);
    col=mix(col,vec3(1.,.76,.27),max(max(line,tip),max(border,.64*chine)));
  `,
  })
  for (const side of [-1, 1]) {
    const socket = group(parent, 0.19 * side, 0.944, 0.063)
    const sets = []
    for (let k = 0; k < 10; k++) {
      const t = k / 9
      const blade = grid(6, 18, (u, v) => {
        const width = (u - 0.5) * 0.414 * Math.pow(Math.max(0.0001, sin(v * PI)), 0.64)
        const bend = (1 - cos(PI * v)) * 0.16
        return [
          side * (0.08 + v * (1.92 - 0.59 * t)),
          0.34 * sin(v * 2.62) - 0.086 * v * v - 0.21 * width * width,
          bend + width,
        ]
      })
      const f = mesh(socket, blade, feather)
      sets.push(f)
    }
    wings.push({ sets, socket, side })
  }
  return (t, g, lean, power, beat) => {
    for (const { sets, socket, side } of wings) {
      socket.visible = g > 0.04
      socket.scale.setScalar(0.12 + 0.88 * g)
      const arc = mix(0.112 * sin(t * 3.45), 0.392 * sin(beat) + 0.093, power)
      socket.rotation.z = side * (0.06 + arc + 0.94 * (1 - g)) + lean * 0.09
      socket.rotation.y = side * (-0.84 * (1 - g))
      for (let k = 0; k < sets.length; k++) {
        const f = sets[k]
        f.rotation.order = 'YXZ'
        f.rotation.y = side * (0.23 - k * 0.142 * g)
        const bend = mix(0.055 * sin(t * 3.45 - k * 0.24), 0.135 * sin(beat - 0.4 - k * 0.156), power)
        f.rotation.z = side * (bend - 0.046 * k)
        f.rotation.x = -0.1 - 0.26 * sin(t * 3.45 - k * 0.28)
      }
    }
  }
}
