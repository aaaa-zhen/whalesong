import * as THREE from 'three'
import { clamp, damp, dist, sin, cos, smooth, turn, vec } from './math.js'
import { setOverSea } from './dunes.js'
import { available, Voyage } from './tide-map.js'
import { seas } from './seas.js'
import { get, store } from './ui.js'

export function tideJourney({
  scene,
  camera,
  renderer,
  u,
  desert,
  state,
  player,
  input,
  follow,
  echo,
  trails,
  sound,
  ui,
  checkpoint,
}) {
  const terrain = seas(scene, camera, renderer, u)
  const landBlocks = player.blocks
  const origin = vec(),
    startCam = vec(),
    startQuat = new THREE.Quaternion()
  const pos = player.pos
  function exit() {
    if (!state.tide) return
    state.tide = null
    terrain.show(-1)
    desert.visible = true
    setOverSea(false)
    player.blocks = landBlocks
    sound.region(-1)
    echo.ping(pos, null)
    state.book.last = -1
    store('tides', state.book)
  }
  function aim() {
    const v = state.tide
    if (!v?.target) return
    follow.lookAt(pos, v.target)
    if (v.level === 1) follow.pitchGoal = 0.06 - clamp((v.target.y - pos.y - 1) * 0.014, -0.18, 0.25)
  }
  function start(i, restart = false) {
    if (!available(state.book, i)) return
    input.clear()
    sound.clearEnding()
    sound.pause(false)
    sound.start()
    sound.region(i)
    desert.visible = false
    setOverSea(true)
    trails.clear()
    const saved = restart ? null : state.book.slots[i]
    const v = (state.tide = new Voyage(i, saved))
    player.blocks = terrain.show(i)
    state.clock = saved?.clock || 0
    state.travel = saved?.travel || 0
    state.stage = 0
    state.collection = new Set()
    state.finale = 0
    state.aim = false
    state.intro = 0
    state.age = 0
    state.day = [1.4, 0.7, 2.9][i]
    state.rest = 0
    ui.messageUntil = 0
    player.reset(saved?.x || 0, saved?.z || 0, saved?.yaw || 0)
    follow.vertical = pos.y
    follow.yaw = follow.targetYaw = player.yaw
    follow.pitch = follow.pitchGoal = 0.07
    follow.manual = 0
    follow.tower = follow.zoom = 0
    follow.distance = 7.4
    v.choose(pos)
    if (v.target) {
      aim()
      follow.yaw = follow.targetYaw
      follow.pitch = follow.pitchGoal
      player.yaw = follow.yaw
    }
    player.canSoar = v.complete || i === 1
    player.flightGate = i === 1 ? v.target : null
    ui.scene(v.complete ? 'free' : 'play')
    if (v.complete) ui.exploreHint()
    else ui.showArea()
    echo.ping(pos, v.target, i === 1)
    sound.effect('start', player)
    sound.whaleTime = 7.6
    checkpoint()
  }
  function win() {
    const v = state.tide
    origin.copy(pos)
    startCam.copy(camera.position)
    startQuat.copy(camera.quaternion)
    player.grounded = false
    player.jumpBuffer = 0
    player.flightGate = null
    state.finale = 0
    state.age = 0
    sound.victory(v.level)
    ui.scene('ride')
    input.clear()
  }
  function touch(i) {
    const v = state.tide
    if (i < 0 || v.marks.has(i)) return false
    v.mark(i, pos, state.t)
    trails.event(v.level === 2 && !v.complete ? 'pickup' : 'tower', player, state.t)
    sound.answer(v.level, v.marks.size - 1)
    ui.progress()
    checkpoint()
    if (v.complete) {
      win()
      return true
    }
    if (v.level === 1) {
      player.boost = 1.32
      player.flightGate = v.target
    } else player.boost = 3.4
    aim()
    echo.ping(pos, v.target, v.level === 1)
    const result = ['潮莲绽放', '穿过风环', '星鳐相随'][v.level]
    ui.flash(
      v.altar ? '星鳐归队　·　回到星盘鸣唱' : result + '　·　' + v.marks.size + ' / ' + v.anchors.length,
      2.2,
    )
    return true
  }
  function sing() {
    const v = state.tide
    if (v.complete) {
      echo.ping(pos, null)
      sound.call(1, 0.39, 0.13, 0.38)
      return
    }
    v.summon = state.t
    if (touch(v.contact(player, true))) return
    if (v.level === 2) v.choose(pos)
    const q = v.target
    echo.ping(pos, q, v.level === 1)
    aim()
    const distance = Math.round(dist(q, pos))
    ui.flash(
      v.level === 2 && !v.altar && distance < 39 ? '星鳐正向你游来' : v.noun + '　·　' + distance + ' 米',
      1.94,
    )
  }
  function move(dt, steps) {
    const v = state.tide
    v.swim(pos, state.t, dt)
    const target = v.target
    // Keep the glide course readable through turns. Free look and side input
    // always take precedence, and singing re-centres a missed ring.
    if (target && v.level === 1 && follow.manual <= 0 && input.y > 0.4 && Math.abs(input.x) < 0.18) {
      const d = dist(target, pos)
      const delta = turn(follow.targetYaw, Math.atan2(pos.x - target.x, pos.z - target.z))
      if (d > 9 && Math.abs(delta) < 0.66) follow.targetYaw += delta * (1 - Math.exp(-3 * dt))
    }
    for (let j = 0; j < steps; j++) player.update(dt / steps, input, follow.yaw)
    if (!v.complete) touch(v.contact(player, false))
  }
  function finish() {
    if (state.mode !== 'ride') return
    const v = state.tide
    state.finale = v.info.duration
    fly(0)
    ui.scene('after')
    const time =
      Math.floor(state.clock / 60) + '′ ' + String(Math.floor(state.clock % 60)).padStart(2, '0') + '″'
    get('#result').textContent =
      v.info.noun + '　' + v.anchors.length + ' / ' + v.anchors.length + '　·　' + time
  }
  function fly(dt) {
    const v = state.tide
    state.finale = Math.min(v.info.duration, state.finale + dt)
    const s = state.finale,
      f = s / v.info.duration
    const rise = smooth(0.04, 0.87, f),
      entry = smooth(0, 0.29, f),
      forward = smooth(0.08, 1, f)
    const night = v.level === 2
    const high = [19, 20, 42][v.level],
      run = [31, 34, 89][v.level]
    const length = run * forward
    const side = sin(f * Math.PI) * [3, 7, -7][v.level]
    pos.set(origin.x + side, origin.y + rise * high + 0.61 * sin(1.84 * s) * entry, origin.z - length)
    player.air = entry
    player.glide = smooth(0, 0.19, f)
    player.yaw += turn(player.yaw, 0) * (1 - Math.exp(-dt * 4))
    player.lean = -0.4 * cos(f * 3.14159) * entry
    player.call = 1 - smooth(0, 0.23, f)
    player.power = damp(player.power, 0.85, 2.5, dt)
    player.beat += dt * 3.8
    player.speed = damp(player.speed, 13, 1.9, dt)
    const narrow = 1 - smooth(0.46, 1.42, camera.aspect)
    const yaw =
      (night ? -0.36 : 0.68) * sin(f * Math.PI) * (1 - 0.92 * narrow) * (follow.reduced ? 0.18 : 1)
    const d = 6.4 + rise * 10
    camera.position.set(
      pos.x + d * sin(yaw),
      pos.y + 1.3 + (night ? -0.21 : 2.36) * rise,
      pos.z + d * cos(yaw),
    )
    camera.lookAt(pos.x, pos.y + 1.63 + (night ? 2.2 : 0.46) * rise, pos.z - 2)
    camera.position.lerpVectors(startCam, camera.position, entry)
    camera.quaternion.slerpQuaternions(startQuat, camera.quaternion.clone(), entry)
    camera.fov = damp(camera.fov, 57, 2, dt)
    camera.updateProjectionMatrix()
    if (dt > 0 && f >= 1) finish()
  }
  return { start, exit, move, aim, sing, finish, fly, terrain }
}
