import { vec, mix, clamp, turn, damp, ease, smooth, sin, cos, dist } from './math.js'
import { ground, height, normal, towers } from './dunes.js'
import { bridgeHeight } from './bridges.js'

export class Motion {
  constructor(onEvent) {
    this.pos = vec()
    this.velocity = vec()
    this.event = onEvent
    this.blocks = []
    this.reset()
  }
  reset(x = 0, z = 0, yaw = -0.14) {
    this.pos.copy(ground(x, z))
    this.velocity.set(0, 0, 0)
    this.yaw = yaw
    this.lean =
      this.speed =
      this.stride =
      this.call =
      this.land =
      this.glide =
      this.air =
      this.airtime =
        0
    this.grounded = true
    this.walked = 0
    this.left = false
    this.jumpBuffer = 0
    this.hover = 0
    this.lift = 0
    this.updraft = 0
    this.lastSong = -5
    this.slide = 0
    this.boost = 0
    this.canSoar = false
    this.flightGate = null
    this.flightTower = null
    this.flightSpeed = 22
    this.flightHeight = 28.6
    this.sailing = false
    this.power = 0
    this.beat = 0
  }
  restoreHeight(y) {
    // Older bookmarks only carry x/z. Do not put a returning flyer under
    // the bridge or cloud ring that they had already climbed above.
    const p = this.pos
    if (!Number.isFinite(y) || y <= p.y || y - p.y > 80) return
    p.y = y
    if (this.flightTower && y === bridgeHeight(p.x, p.z)) return
    this.grounded = false
    this.sailing = true
    this.air = this.glide = 1
    this.airtime = 0.2
  }
  jump() {
    this.jumpBuffer = 0.17
  }
  sing(t) {
    if (t - this.lastSong < 1.05) return
    this.call = 1
    this.lastSong = t
    this.event('sing')
  }
  launch(force = 15) {
    this.velocity.y = force
    this.grounded = false
    this.sailing = false
    this.hover = 0.78
    this.airtime = 0.32
    this.updraft = 2.25
    this.boost = 3.1
    this.event('launch')
  }
  update(dt, input, camYaw) {
    const p = this.pos,
      v = this.velocity
    const length = Math.hypot(input.x, input.y)
    const amount = clamp(length)
    const f = length ? 0.999 / length : 0
    const dx = (input.x * cos(camYaw) - input.y * sin(camYaw)) * f
    const dz = (-input.x * sin(camYaw) - input.y * cos(camYaw)) * f
    const wants = amount > 0.04
    const floor = height(p.x, p.z)
    const n = normal(p.x, p.z)
    const grade = clamp((n.x * dx + n.z * dz) / n.y, -1, 1)
    const downhill = smooth(0.075, 0.49, grade)
    this.slide = damp(this.slide, this.grounded && wants ? downhill : 0, 5, dt)
    this.boost = Math.max(this.boost - dt, 0)
    this.updraft = Math.max(this.updraft - dt, 0)
    const targetSpeed = 8.1 + downhill * 5.7 - this.slide * downhill * 0.83 + Math.min(0, grade) * 2.25
    let maxSpeed = mix(targetSpeed, 14.6 + 7.3 * this.power, this.glide) + clamp(this.boost) * 4.1
    const tower = this.flightTower
    const approach = tower ? 1 - smooth(10, 27, dist(p, tower)) : 0
    if (tower && (this.sailing || input.hold)) {
      // Let the young traveler outpace a walk. Slow the last few metres so
      // the player has time to sing even while still holding forward.
      maxSpeed = Math.min(maxSpeed, mix(this.flightSpeed, 4.6, approach))
    } else maxSpeed = Math.min(this.speedLimit ?? Infinity, maxSpeed)
    // A saved game may restart on the cloud deck directly under a ring.
    // Give the updraft enough time to lift the player on the approach.
    if (this.flightGate && input.hold) {
      const q = this.flightGate
      const ahead = (q.x - p.x) * dx + (q.z - p.z) * dz
      if ((dist(p, q) < 3 || (ahead > 0 && ahead < 68)) && Math.abs(p.y + 1 - q.y) > 5) {
        maxSpeed = Math.min(maxSpeed, (Math.max(0, ahead - 1.6) * 8.2) / Math.abs(q.y - p.y - 1))
      }
    }
    if (wants) {
      const desired = Math.atan2(-dx, -dz)
      const ang = turn(this.yaw, desired)
      this.lean = damp(this.lean, clamp(ang, -0.9, 0.9), 5.4, dt)
      this.yaw += ang * ease(this.grounded ? 13 : 6.8, dt)
    } else this.lean = damp(this.lean, 0, 3.4, dt)
    const friction = this.grounded ? (wants ? 6.7 : 9) : wants ? 3.4 : 1.6
    v.x = damp(v.x, dx * maxSpeed * amount, friction, dt)
    v.z = damp(v.z, dz * maxSpeed * amount, friction, dt)
    this.speed = Math.hypot(v.x, v.z)
    if ((this.jumpBuffer > 0 || (this.canSoar && input.hold)) && this.grounded) {
      v.y = 8.2 + this.slide * 0.75
      this.grounded = false
      this.jumpBuffer = 0
      this.airtime = 0
      this.hover = 0.35
      this.event('jump')
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt)
    this.airtime = this.grounded ? 0 : this.airtime + dt
    // A tap stays a jump. Holding opens the wings even outside a thermal.
    const climb = this.canSoar && input.hold && this.airtime > 0.175
    if (climb && !this.sailing) {
      this.beat = 0
      this.sailing = true
      this.event('soar')
    }
    this.power = damp(this.power, climb ? 1 : 0, climb ? 3.11 : 2.6, dt)
    const soar =
      !this.grounded && ((input.hold && this.airtime > 0.175) || this.updraft > 1 || this.sailing)
    this.glide = damp(this.glide, soar ? 1 : 0, soar ? 5 : 9, dt)
    if (!this.grounded) {
      if (this.sailing) {
        const prev = this.beat
        this.beat += dt * (4.53 + 0.77 * clamp(this.speed / 21))
        if (climb && sin(prev) >= 0 && sin(this.beat) < 0) this.event('wing')
        // Sample the next slope as well as the ground beneath the traveler.
        const x = p.x + v.x * 0.76,
          z = p.z + v.z * 0.76
        let cruise = this.flightHeight + mix(floor, height(x, z), 0.55)
        if (tower) {
          // Stay clear until the trailing camera has also crossed the deck.
          cruise = Math.max(cruise, bridgeHeight(x, z, 12) + 6, bridgeHeight(p.x, p.z, 10) + 5)
        }
        const altitude = this.flightGate
          ? this.flightGate.y - 1
          : tower
            ? mix(cruise, tower.y + 8.6, approach)
            : cruise
        const clearance = altitude - p.y
        const rate = climb
          ? clamp(clearance * (this.flightGate ? 1.5 : 0.74), -8.7, 10.9) - 1.52 * cos(this.beat)
          : -clamp((p.y - floor) * 0.48 + 2.18, 2.18, 10.3)
        v.y = damp(v.y, rate, 3.7, dt)
      } else if (soar) {
        this.hover = Math.max(0, this.hover - dt)
        v.y = Math.max(-2.38, v.y - (v.y > 0 ? 12.5 : 6) * dt)
        if (this.hover > 0.08 && v.y < 0) v.y = 0
      } else v.y = Math.max(-28, v.y - 18.8 * dt)
    }
    p.x += v.x * dt
    p.z += v.z * dt
    for (const block of this.blocks) {
      const x = p.x - block.x,
        z = p.z - block.z,
        r = block.r + 0.24
      if (Math.abs(x) > r || Math.abs(z) > r || p.y > block.top) continue
      const d = Math.hypot(x, z)
      if (d < r && d > 0.0001) {
        const penetration = (r - d) / d
        p.x += x * penetration
        p.z += z * penetration
        const inward = Math.min(0, (v.x * x + v.z * z) / (d * d))
        v.x -= x * inward
        v.z -= z * inward
      }
    }
    p.x = clamp(p.x, -292, 292)
    p.z = clamp(p.z, -744, 102)
    let newFloor = height(p.x, p.z)
    if (tower) {
      const deck = bridgeHeight(p.x, p.z)
      // Land from above, but keep the arch open for players on foot.
      if (p.y >= deck) newFloor = Math.max(newFloor, deck)
      if (this.grounded && p.y - newFloor > 0.8) this.grounded = false
    }
    if (this.grounded) p.y = newFloor
    else {
      p.y += v.y * dt
      if (p.y <= newFloor) {
        this.land = clamp((Math.abs(v.y) + 3) * 0.092)
        p.y = newFloor
        v.y = 0
        this.grounded = true
        this.sailing = false
        this.updraft = 0
        this.event('land')
      }
    }
    this.air = damp(this.air, this.grounded ? 0 : 1, 10, dt)
    this.land = damp(this.land, 0, 8, dt)
    this.call = Math.max(0, this.call - dt * 1.34)
    if (this.grounded) {
      const runDist = this.speed * dt * (1 - this.slide * 0.81)
      this.stride += runDist * 1.976
      this.walked += runDist
      if (this.walked > 1.59) {
        this.walked %= 1.59
        this.left = !this.left
        this.event('step')
      }
    }
  }
}

export class Follow {
  constructor(camera) {
    this.camera = camera
    this.yaw = 0
    this.targetYaw = 0
    this.pitch = 0.14
    this.pitchGoal = 0.14
    this.manual = 0
    this.zoom = 0
    this.distance = 8.1
    this.vertical = height(0, 0)
    this.breath = 0
    this.rate = 1
    this.tower = 0
    this.reduced = false
  }
  orbit(x, y) {
    this.targetYaw -= x * this.rate
    this.pitchGoal = clamp(this.pitchGoal + y * this.rate, -0.31, 0.87)
    this.manual = 3.65
  }
  lookAt(p, q) {
    this.targetYaw = this.yaw + turn(this.yaw, Math.atan2(p.x - q.x, p.z - q.z))
    this.pitchGoal = 0.12
    this.manual = 0.8
  }
  update(dt, t, hero, title = 0, stage = 0, age = 100) {
    const p = hero.pos,
      camera = this.camera
    const run = clamp(hero.speed / 13),
      flight = hero.glide
    const intro = smooth(0, 1, title)
    const wide = clamp((1.5 - camera.aspect) * 0.83)
    const idle = this.reduced ? 0 : intro
    this.manual = Math.max(0, this.manual - dt)
    const x = sin(this.yaw),
      z = cos(this.yaw)
    if (this.manual <= 0 && (run > 0.08 || hero.sailing)) {
      const a = height(p.x - 12 * x, p.z - 12 * z),
        b = height(p.x + 3 * x, p.z + 3 * z)
      const slope = clamp((b - a) / 15, -0.4, 0.47)
      const escort = hero.flightTower && (stage === 1 || (stage === 2 && age < 9))
      const cruising = (escort ? 0.123 : 0.23) + 0.062 * clamp((p.y - height(p.x, p.z)) / 30)
      this.pitchGoal = damp(
        this.pitchGoal,
        hero.flightGate
          ? 0.067 - clamp((hero.flightGate.y - p.y - 1) * 0.014, -0.179, 0.25)
          : hero.sailing
            ? cruising
            : Math.min(escort && flight > 0.1 ? 0.186 : 0.87, 0.113 + 0.49 * slope + 0.095 * flight),
        1.8,
        dt,
      )
    } else if (hero.flightTower && stage === 1 && age < 9 && this.manual <= 0 && !this.reduced) {
      // Keep the guide in view when the player pauses on the first slope.
      this.pitchGoal = damp(this.pitchGoal, -0.025, 1.7, dt)
    }
    this.yaw += turn(this.yaw, this.targetYaw) * ease(16, dt)
    this.pitch = damp(this.pitch, this.pitchGoal, 10, dt)
    const angle = mix(this.yaw, 0, intro)
    const backX = sin(angle),
      backZ = cos(angle)
    const gate = age < 1.51 && stage > 0 ? towers[stage - 1] : towers[stage]
    const turnTo = gate ? Math.atan2(p.x - gate.x, p.z - gate.z) : 3
    const framing =
      gate && this.manual < 0.32 && !this.reduced
        ? (1 - smooth(10, 32, dist(gate, p))) * (1 - smooth(0.36, 1.63, Math.abs(turn(angle, turnTo))))
        : 0
    this.tower = damp(this.tower, framing, 2.5, dt)
    const desired = mix(
      5.78 + this.tower * 2.21 + this.zoom + wide + run * 0.89 + flight * 1.18,
      8.1 + wide * 0.91,
      intro,
    )
    this.distance = damp(this.distance, desired, 4.2, dt)
    if (intro === 1) this.distance = desired
    const d = this.distance + 0.1 * sin(t * 0.41) * idle
    const gatePitch = hero.flightTower
      ? mix(-0.208, 0.08, smooth(0.6, 7.5, p.y - height(p.x, p.z)))
      : -0.208
    let pitch = mix(mix(this.pitch, gatePitch, this.tower), 0.016 + idle * 0.0016 * sin(t * 0.37), intro)
    this.vertical = damp(this.vertical, p.y, hero.grounded ? 13 : 7.3, dt)
    this.vertical = clamp(this.vertical, p.y - 0.83, p.y + 0.44)
    let anchor = this.vertical + mix(1.19 + d * (0.084 + flight * 0.016), 2.35 + wide * 0.26, intro)
    let y = anchor + Math.tan(pitch) * d
    // Check the line of sight to the body. A terrain sample very close
    // to the feet used to tip the whole camera down on a sloping dune.
    const sight = p.y + 0.52
    for (let i = 1; i <= 7; i++) {
      const k = i / 7,
        h = height(p.x + d * backX * k, p.z + d * backZ * k)
      y = Math.max(y, sight + (h + 0.072 + k * 0.61 - sight) / k)
    }
    pitch = Math.atan2(y - anchor, d)
    camera.position.set(p.x + d * backX, y, p.z + d * backZ)
    const roll = this.reduced ? 0 : hero.lean * 0.039 * flight
    camera.rotation.set(-pitch, angle, roll, 'YXZ')
    const wanted =
      mix(51.8 + run * (this.reduced ? 1 : 4.1) + flight * (this.reduced ? 1 : 4), 48, intro) + wide * 6
    camera.fov = damp(camera.fov, wanted, 3.5, dt)
    if (intro === 1) camera.fov = wanted
    camera.updateProjectionMatrix()
  }
}
