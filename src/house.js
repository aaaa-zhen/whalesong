// Two seats face the sunset. Their positions stay fixed through the years.
import * as T from 'three'
import { clamp, cos, grid, group, mesh, rgb, rng, sin, smooth, TAU, tube, vec } from './math.js'
import { band, ell, loop, paint } from './paint.js'
import { flare } from './glow.js'

// Bake the static timbers and flowers into one draw per finish.
function join(root) {
  let sets = new Map()
  for (const m of [...root.children]) {
    if (m.isMesh) {
      m.updateMatrix()
      const a = sets.get(m.material) || []
      a.push(m)
      sets.set(m.material, a)
    }
  }
  for (const [mat, parts] of sets) {
    if (parts.length < 2) continue
    const out = new T.BufferGeometry(), idx = [], attrs = { position: [], normal: [], uv: [] }
    for (const m of parts) {
      const g = m.geometry.clone().applyMatrix4(m.matrix), off = attrs.position.length / 3
      for (let i = 0; i < (g.index?.count ?? g.attributes.position.count); i++) {
        idx.push(off + (g.index ? g.index.array[i] : i))
      }
      for (const name in attrs) attrs[name].push(...g.attributes[name].array)
      root.remove(m)
    }
    for (const name in attrs) {
      out.setAttribute(name, new T.Float32BufferAttribute(attrs[name], name === 'uv' ? 2 : 3))
    }
    out.setIndex(idx)
    mesh(root, out, mat)
  }
}
export function homestead(scene, u) {
  const home = group(scene), path = group(scene), r = rng(5784)
  const ink = paint(u, 0x322035),
    wood = paint(u, 0x774134),
    pine = paint(u, 0x975637),
    jade = paint(u, 0x134550, { shine: .18, double: true }),
    tile = paint(u, 0x286073, { double: true }),
    gold = paint(u, 0xffb658, { glow: .34 }),
    ivory = paint(u, 0xffecbe),
    red = paint(u, 0xe55546),
    glow = paint(u, 0xffb757, { glow: .84 }),
    bark = paint(u, 0x573443)
  const cube = new T.BoxGeometry(), pebble = new T.DodecahedronGeometry(1, 0)
  function box(g, m, x, y, z, w, h, d) {
    const o = mesh(g, cube, m, x, y, z)
    o.scale.set(w, h, d)
    return o
  }
  function lantern(g, x, y, z, size = 1) {
    const a = group(g, x, y, z)
    a.scale.setScalar(size)
    ell(a, glow, 0, 0, 0, .26, .37, .26)
    for (const s of [-1, 1]) band(a, ink, 0, .32 * s, 0, .15, .15, .065, 10)
    band(a, red, 0, -.5, 0, .015, .045, .29, 7)
    flare(a, 0, 0, .11, 3, 3, 0xff833c, .75)
    return a
  }
  const deck = group(home)
  band(deck, ink, 0, -.48, -18, 13, 10, .89, 48)
  band(deck, wood, 0, -.116, -18, 12.73, 12.97, .25, 48)
  for (let i = 0; i < 49; i++) {
    const z = (i - 24) * .51
    box(deck, i % 5 ? wood : pine, 0, .009, z - 18, 2 * Math.sqrt(163 - z * z), .026, .495)
  }
  for (let i = 0; i < 12; i++) box(deck, pine, 0, -.06, -i * .54, 3.4, .16, .53)
  // Pavilion with lifted eaves, a ridge finial and paper windows.
  const house = group(home, -6, .018, -19)
  house.rotation.y = .76
  band(house, ink, 0, .17, 0, 3.15, 3.3, .34, 8)
  for (let k = 0; k < 8; k++) {
    const a = TAU * k / 8, x = 2.64 * sin(a), z = 2.64 * cos(a)
    band(house, wood, x, 1.91, z, .103, .134, 3.52)
    band(house, gold, x, 3.14, z, .143, .143, .1)
    const b = a + Math.PI / 8
    const wall = (m, y, w, h, d) => {
      box(house, m, 2.42 * sin(b), y, 2.42 * cos(b), w, h, d).rotation.y = b
    }
    wall(ink, 3.35, 2.13, .25, .24)
    if (k !== 0 && k !== 7) {
      wall(glow, 2, 1.93, 2.31, .055)
      wall(wood, .66, 2, .67, .12)
      for (let j = 0; j < 5; j++) wall(wood, 1 + j * .52, 2, .043, .09)
      for (let j = -2; j <= 2; j++) {
        box(
          house,
          wood,
          2.42 * sin(b) + .37 * j * cos(b),
          2,
          2.42 * cos(b) - .37 * j * sin(b),
          .04,
          2.4,
          .092,
        ).rotation.y = b
      }
    }
  }
  for (const [rad, y, h] of [[4.15, 3.24, 1.59], [2.53, 4.48, 1.72]]) {
    const pt = (a, v) => {
      let d = rad * (.04 + .96 * v)
      return [sin(a) * d, y + h * (1 - v) ** 2 + .5 * v ** 4 * (.55 + .45 * cos(8 * a)), cos(a) * d]
    }
    mesh(house, grid(64, 12, (s, v) => pt(s * TAU, v)), rad > 3 ? tile : jade)
    for (let j = 0; j < 16; j++) {
      tube(
        house,
        Array.from({ length: 9 }, (_, i) => pt(j * TAU / 16, i / 8)),
        .047,
        j % 2 ? jade : gold,
        12,
        5,
      )
    }
    tube(house, Array.from({ length: 65 }, (_, i) => pt(i * TAU / 64, 1)), .067, ink, 96, 6)
  }
  band(house, gold, 0, 6.46, 0, .01, .113, .94)
  ell(house, gold, 0, 6.31, 0, .18, .22, .18)
  for (const x of [-2, 2]) lantern(house, x, 2.67, 2.6)
  const seats = []
  for (const side of [-1, 1]) {
    const x = side * .56
    band(deck, ink, x, .058, -22, .514, .49, .08, 30)
    ell(deck, side < 0 ? tile : red, x, .118, -22, .498, .088, .49)
    loop(deck, gold, x, .127, -22, .493, .012).rotation.x = Math.PI / 2
    const l = lantern(home, 3.26 * side, 1.82, -22.55)
    seats.push(l)
    band(deck, ink, 3.26 * side, .67, -22.55, .054, .084, 1.38, 8)
  }
  const tree = group(home, 5.1, 0, -19.4), canopy = group(tree), leaf = paint(u, 0xff858b, { rim: .54 })
  tube(tree, [[0, 0, 0], [.29, 1.64, 0], [-.54, 3.35, .29], [.16, 5.5, 0]], .32, bark)
  for (let j = 0; j < 10; j++) {
    const a = j * 2.4, x = sin(a) * r(1.8, 3.4), z = cos(a) * r(1.4, 2.62), y = r(3.6, 5.85)
    tube(tree, [[-.25, 2.33, 0], [x * .48, y - .8, z * .55], [x, y, z]], .121, bark)
    for (let i = 0; i < 14; i++) {
      mesh(canopy, pebble, leaf, x + r(-1, 1), y + r(-.46, .52), z + r(-.83, .83)).scale.set(
        r(.61, 1.23),
        r(.37, .75),
        r(.68, 1.22),
      )
    }
  }
  const garden = group(home, -2.88, 0, -15.12)
  const blush = paint(u, 0xff876d, { glow: .35 })
  for (let i = 0; i < 54; i++) {
    const a = r(0, TAU), d = r(.09, 1.9), x = sin(a) * d, z = cos(a) * d, h = r(.24, .75)
    band(garden, jade, x, h / 2, z, .014, .029, h, 4)
    for (let k = 0; k < 5; k++) {
      const b = k * TAU / 5
      mesh(garden, pebble, i % 2 ? blush : ivory, x + .088 * sin(b), h, z + .088 * cos(b)).scale.set(
        .087,
        .075,
        .086,
      )
    }
    mesh(garden, pebble, gold, x, h + .04, z).scale.setScalar(.073)
  }
  const relic = group(home, .56, .21, -22)
  const cloth = mesh(
    relic,
    grid(
      6,
      26,
      (
        x,
        y,
      ) => [
        (x - .5) * .25 + .059 * sin(y * 7),
        .04 * sin(y * 15) - .18 * smooth(.62, .83, y),
        y * .94 - .31,
      ],
    ),
    paint(u, 0xfa614c, { double: true, glow: .14 }),
  )
  cloth.rotation.y = .32
  for (let j = 0; j < 2; j++) {
    box(relic, gold, .137, .0 - .141 - j * .013, .4 + j * .037, .25, .018, .015).rotation.y = .32
  }
  const snow = new Float32Array(370 * 3)
  for (let i = 0; i < snow.length; i += 3) {
    snow[i] = r(-11, 11)
    snow[i + 1] = r(0, 11)
    snow[i + 2] = r(-32, -8)
  }
  const particles = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(snow, 3)),
    new T.PointsMaterial({
      size: .055,
      transparent: true,
      opacity: .82,
      color: 0xffd6b8,
      depthWrite: false,
    }),
  )
  home.add(particles)
  for (let i = 0; i < 120; i++) {
    const z = 2 - i * .635
    box(path, i % 6 ? wood : pine, 0, -.086, z, 4.21, .22, .615)
    for (const side of [-1, 1]) {
      box(path, gold, side * 1.84, .028, z, .025, .016, .637)
      if (i % 8 === 0) {
        box(path, ink, side * 2.04, .39, z, .122, 1.64, .122)
        band(path, gold, side * 2.04, 1.2, z, .12, .108, .08, 6)
        box(path, wood, side * 2.04, .732, z - 2.54, .08, .102, 5.11)
        if (i % 24 === 0) lantern(path, side * 2.04, 1.42, z, .55)
      }
    }
  }
  for (const g of [house, deck, tree, canopy, garden, path]) join(g)
  const tint = [0xff9b98, 0x4fa991, 0xfa7a30, 0xf2edf2].map(rgb)
  const blooms = group(scene)
  const halo = flare(blooms, 0, 0, 0, 2, 2, 0xffda78, 1.4, .76)
  const ring = loop(blooms, gold, 0, -.55, 0, .64, .012, 48)
  ring.rotation.x = Math.PI / 2

  return (n, p, s, t, target, dt) => {
    home.visible = [6, 7, 8, 10].includes(n)
    path.visible = n === 9 || n === 11
    blooms.visible = !!target && n >= 6 && n !== 12
    if (blooms.visible) {
      blooms.position.set(target.x, target.y + .85 + .061 * sin(t * 2), target.z)
      halo.material.uniforms.power.value = 1.15 + .32 * cos(t * 3)
      ring.scale.setScalar(1 + .12 * sin(t * 2))
    }
    if (!home.visible) return
    const season = n === 6 ? 0 : n === 7 ? Math.min(p, 3) : n === 8 ? 1 : 3

    tree.scale.setScalar(n === 6 ? .61 : n === 7 ? .68 + .102 * season : 1.08)
    garden.scale.setScalar(n === 6 ? (p < 2 ? .001 : .01 + .99 * smooth(0, 1.5, s)) : 1)
    canopy.scale.set(1, season === 3 ? .86 : 1, 1)
    leaf.uniforms.base.value.lerp(tint[season], 1 - Math.exp(-dt * 2))
    seats[0].visible = n !== 6 || p > 0
    seats[1].visible = n !== 10 && (n !== 6 || p > 0 && s > .64 || p > 1)
    relic.visible = n === 10
    glow.uniforms.params.value.z = n === 10 ? .03 : n === 6 && !p ? .06 : .86
    particles.material.color.set([0xffc2af, 0xffe275, 0xff7f39, 0xe5f5ff][season])
    for (let i = 0; i < snow.length; i += 3) {
      snow[i] += dt * (.31 + .22 * cos(i + t))
      if (snow[i] > 11) snow[i] -= 22
      snow[i + 1] -= dt * (.53 + .29 * sin(t * .22 + i))
      if (snow[i + 1] < 0) snow[i + 1] += 11
    }
    particles.geometry.attributes.position.needsUpdate = true
  }
}
