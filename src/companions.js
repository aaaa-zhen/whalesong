import { clamp, cos, damp, ease, mix, sin, smooth, turn, vec } from './math.js'
import { height } from './dunes.js'
import { traveler } from './traveler.js'

// Companions keep their own pace and gait. Only their destinations move with
// the traveler, so turning round doesn't instantly swap two people in space.
export function companions(scene, u) {
  function actor(costume, size) {
    return {
      costume,
      model: null,
      size,
      pos: vec(),
      yaw: 0,
      speed: 0,
      stride: 0,
      glide: 0,
      slide: 0,
      air: 0,
      beat: 0,
      lean: 0,
      power: 0,
      call: 0,
      look: 0,
      gaze: 0,
      ageing: 0,
      sit: 0,
    }
  }
  const partner = actor('coral', 0.96)
  const cub = actor('amber', 0.62)
  const launch = vec()
  let previous = -1, prevPhase = -1, heading = 0, since = 0

  function show(a, visible) {
    if (visible) a.model ??= traveler(scene, u, a.costume)
    a.model?.visible(visible)
  }
  function reset(a, yaw) {
    a.yaw = yaw
    a.speed =
      a.stride =
      a.air =
      a.glide =
      a.power =
      a.call =
      a.sit =
        0
    a.look =
      a.gaze =
      a.lean =
      a.ageing =
        0
    a.model.root.scale.setScalar(a.size)
  }
  function steer(a, angle, dt) {
    const arc = turn(a.yaw, angle)
    a.yaw += arc * ease(8.6, dt)
    a.lean = damp(a.lean, clamp(arc, -0.6, 0.6), 6, dt)
  }
  function walk(a, x, z, cap, restYaw, dt) {
    const dx = x - a.pos.x, dz = z - a.pos.z
    const d = Math.hypot(dx, dz)
    const step = Math.min(d * ease(6.6, dt), cap * dt)
    if (d > 0.002) {
      a.pos.x += dx * step / d
      a.pos.z += dz * step / d
    }
    a.speed = damp(a.speed, dt ? step / dt : 0, 10, dt)
    a.stride += step * 1.976 / a.size
    const travelYaw = Math.atan2(-dx, -dz)
    const yaw = restYaw + smooth(0.09, 0.65, d) * turn(restYaw, travelYaw)
    steer(a, yaw, dt)
  }
  // Resolve overlaps even when the player walks right through the resting
  // point. Ignore a crossing overhead, e.g. a child learning to fly.
  function separate(a, b, radius) {
    if (Math.abs(a.pos.y - b.pos.y) > 1.28) return
    const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z
    const d = Math.hypot(dx, dz)
    if (d >= radius) return
    a.pos.x += (radius - d) * (d > 0.0001 ? dx / d : cos(heading))
    a.pos.z += (radius - d) * (d > 0.0001 ? dz / d : -sin(heading))
  }
  function update(dt, t, hero, chapter, phase, elapsed) {
    const adult = chapter >= 4 && chapter <= 9
    const newborn = chapter === 12 && phase >= 2
    const young = chapter === 8 || newborn
    const entered = chapter !== previous || phase < prevPhase || (newborn && prevPhase < 2)
    const takingOff = chapter === 8 && phase >= 2 && (entered || prevPhase < 2)
    previous = chapter
    prevPhase = phase
    show(partner, adult)
    show(cub, young)
    if (!adult && !young) return

    const p = hero.pos
    if (entered) {
      since = 0
      heading = hero.yaw
      if (adult) reset(partner, heading)
      if (young) reset(cub, heading)
      if (newborn) cub.pos.set(0, height(0, 0), 0)
    }
    since += dt
    const seated = (chapter === 6 || chapter === 7) ? hero.sit || 0 : 0
    heading += turn(heading, hero.yaw) * ease(seated ? 8 : 4.6, dt)
    const right = cos(heading), back = sin(heading)
    const response = t - hero.lastSong - 0.72
    const reply = response >= 0 && response < since ? 1 - smooth(0, 0.77, response) : 0
    const flight = hero.glide || 0
    const moving = smooth(0.42, 4, hero.speed)
    const wait = chapter === 4 && phase === 0
    const narrow = 1 - smooth(0.49, 1.16, u.uViewport.value.x / Math.max(1, u.uViewport.value.y))
    // Open a space between the parents. The smaller fox is farther from
    // the camera, so its lateral offset must also account for perspective.
    const family = chapter === 8 ? (phase < 2 ? 1 : 1 - smooth(1.7, 5.6, elapsed)) : 0
    const gap = 1.98 - narrow * 0.56

    if (adult) {
      const a = partner
      // In the bay she stands on the far side of the first blossom. A
      // greeting reaches the traveler before they can make out her face.
      const youth = chapter < 6
      const old = chapter === 9
      const play = youth ? sin(t * 1.25) * 0.29 : 0
      const lane = old ? 1.14 : mix(mix(1.08, 1.56 + play, moving), gap, family)
      const side = mix(lane, 3.56 - narrow * 1.82, flight)
      const lead = mix(0.06 + moving * (old ? -0.36 : 0.68), 2.5 + narrow * 2.3, flight)
      let x = wait ? 2.42 : p.x + right * mix(side, 1.12, seated) - back * lead * (1 - seated)
      if (old) x = clamp(x, -1.5, 1.5)
      const z = wait ? -53.5 : p.z - back * mix(side, 1.12, seated) - right * lead * (1 - seated)
      const y = height(x, z) + Math.max(0, p.y - height(p.x, p.z))
      if (entered) {
        a.pos.set(x, wait ? height(x, z) : y, z)
        a.yaw = wait ? Math.atan2(x - p.x, z - p.z) : heading
      }
      const face = Math.atan2(a.pos.x - p.x, a.pos.z - p.z)
      const interest = wait ? 1 : (1 - moving) * (1 - seated) * (0.22 + 0.48 * reply)
      const rest = heading + interest * turn(heading, face)
      walk(a, x, z, old ? 3.4 : 12 + flight * 20, rest, dt)
      separate(a, hero, 0.84)
      if (old && Math.abs(a.pos.x) > 1.54) {
        a.pos.x = clamp(a.pos.x, -1.54, 1.54)
        const safeZ = Math.sqrt(Math.max(0, 0.84 ** 2 - (a.pos.x - p.x) ** 2))
        if (Math.abs(a.pos.z - p.z) < safeZ) {
          a.pos.z = p.z + (a.pos.z < p.z ? -safeZ : safeZ)
        }
      }
      const floor = height(a.pos.x, a.pos.z)
      const lift = wait ? 0 : Math.max(0, y - height(x, z)) + flight * (0.38 + sin(t * 1.45) * 0.36)
      a.pos.y = Math.max(floor, damp(a.pos.y, floor + lift, 9, dt))
      a.air = smooth(0.02, 0.45, a.pos.y - floor)
      a.glide = damp(a.glide, wait ? 0 : flight, 6.2, dt)
      a.power = hero.power || 0
      a.beat = (hero.beat || 0) - 0.62
      a.call = reply
      a.ageing = old ? 0.94 : chapter === 8 ? 0.32 : chapter === 7 ? clamp(phase / 8) : 0
      a.sit = damp(a.sit, seated, 7, dt)
      const look = clamp(turn(a.yaw, face), -0.68, 0.68)
      const glance = Math.pow(Math.max(0, sin(t * 0.79)), 4)
      a.look = damp(a.look, look * (1 - moving * 0.8) * (0.32 + 0.63 * glance + 0.45 * reply), 4, dt)
      a.gaze = damp(a.gaze, chapter === 8 && phase >= 2 ? 0.39 : 0.06 * seated, 3, dt)
      a.model.animate(t + 1.38, dt, a)
    }
    if (young) {
      const a = cub
      if (newborn) {
        // The last shot restages the opening, this time beneath the player.
        // The first uncertain steps pause while the cub looks up.
        const walk = smooth(0.8, 3.8, elapsed) + 3.4 * smooth(4.9, 8.6, elapsed) +
          6 * smooth(8.3, 12.7, elapsed)
        const x = 0.24 * sin(walk * 1.72), z = -walk
        const distance = Math.hypot(x - a.pos.x, z - a.pos.z)
        a.pos.set(x, height(x, z), z)
        a.speed = Math.min(5.2, dt ? distance / dt : 0)
        a.stride = walk * 3.2
        a.gaze = 0.58 * smooth(2.72, 4.28, elapsed) * (1 - smooth(4.94, 6.42, elapsed))
        a.call = 0.62 * a.gaze
        a.yaw = -0.23 * cos(walk * 1.72)
        a.model.root.scale.setScalar(a.size * smooth(0, 0.86, elapsed))
      } else {
        const side = gap * (0.69 + sin(t * 2.15) * 0.13)
        const lead = 2.6 + 0.54 * sin(t * 1.55)
        const x = p.x + right * side - back * lead
        const z = p.z - back * side - right * lead
        if (entered) a.pos.set(x, height(x, z), z)
        if (takingOff) launch.copy(a.pos)
        if (phase < 2) {
          const facing = Math.atan2(a.pos.x - p.x, a.pos.z - p.z)
          walk(a, x, z, 13, facing, dt)
          separate(a, hero, 0.71)
          separate(a, partner, 0.71)
          a.call = response >= 0.33 ? 1 - smooth(0.33, 1.05, response) : 0
          const hop = 0.36 * Math.max(0, sin(t * 3.5)) ** 4
          a.pos.y = height(a.pos.x, a.pos.z) + hop
          a.air = hop * 1.8
        } else {
          // Launch from a world-space point. Running after the cub can't
          // move its departure point, and singing won't call it back.
          const e = elapsed
          const path = e * smooth(0, 3.7, e) * (0.44 + 0.56 * smooth(3, 7.8, e))
          const lift = smooth(0.38, 1.6, e)
          a.pos.set(
            launch.x + 4.2 * sin(e * 0.72) * lift,
            launch.y + (1.05 + 1.03 * e + 0.244 * e * e + 0.64 * sin(e * 3.4)) * lift,
            launch.z - path * 13.4,
          )
          steer(a, -0.22 * cos(e * 0.72), dt)
          a.speed = 9.4 * lift
          a.glide = smooth(0.22, 1.27, e)
          a.air = smooth(0.26, 0.78, e)
          a.power = 1
          a.beat = e * 5.6
          a.call = 0
        }
      }
      a.model.animate(t + 2.07, dt, a)
    }
  }
  return { update, partner, cub }
}
