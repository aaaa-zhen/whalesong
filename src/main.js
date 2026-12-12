import * as THREE from 'three'
import { swifts } from './flock.js'
import { whales } from './whales.js'
import { traveler } from './traveler.js'
import { Sound } from './audio.js'
import { Input } from './input.js'
import { Motion, Follow } from './motion.js'
import { UI, get, fullscreen, retrieve, store } from './ui.js'
import { clamp, damp, mix, vec, smooth, sin, cos, dist, turn } from './math.js'
import { lightRig, shadowPass } from './light.js'
import { lens } from './lens.js'
import { sky } from './sky.js'
import { height, ground, dunes, towers, endPoint } from './dunes.js'
import { beacons, compass, currents, routePoint, feathers } from './beacons.js'
import { landscape } from './landscape.js'
import { traces } from './traces.js'
import { motes } from './glow.js'
import { ruins } from './ruins.js'
import { bookFrom, firstUnfinished, available } from './tide-map.js'
import { tideJourney } from './voyage.js'

// The bookmark stores only durable progress. Transient motion, camera banks
// and particle state restart from a stable point on the sand.
function readBookmark() {
  const saved = retrieve('checkpoint')
  if (!saved || !Number.isInteger(saved.stage) || saved.stage < 0 || saved.stage > 3) return null
  if (![saved.x, saved.z, saved.yaw, saved.clock, saved.travel].every(Number.isFinite)) return null
  if (Math.abs(saved.x) > 292 || saved.z < -744 || saved.z > 102 || saved.travel < 0 || saved.clock < 0)
    return null
  if (
    !Array.isArray(saved.collection) ||
    !saved.collection.every((i) => Number.isInteger(i) && i >= 0 && i < feathers.length)
  )
    return null
  return saved
}

function createGame() {
  const canvas = get('#world')
  const loading = get('#loading')
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.06, 1700)
  const light = lightRig(),
    u = light.u
  const glass = lens(renderer, camera, scene, u)
  renderer.info.autoReset = false
  const shadow = shadowPass(renderer, scene, u)
  const sound = new Sound()
  const player = new Motion(onEvent),
    pos = player.pos
  const follow = new Follow(camera)
  const state = {
    mode: 'title',
    intro: 1,
    clock: 0,
    day: 0,
    stage: 0,
    t: 0,
    age: 200,
    collection: new Set(),
    saved: readBookmark(),
    book: bookFrom(retrieve('tides')),
    tide: null,
    tidalLink: new URLSearchParams(location.search).get('voyage') === 'tides',
    finale: 0,
    travel: 0,
    aim: false,
    rest: 0,
  }
  sky(scene, u)
  const desert = new THREE.Group()
  scene.add(desert)
  const terrain = dunes(desert, u)
  const hero = traveler(scene, u)
  swifts(scene, u)
  const pods = whales(scene, u)
  const remains = ruins(desert, u, player.blocks)
  const places = beacons(desert, u, player.blocks)
  const plants = landscape(desert, u, player.blocks)
  const trails = traces(scene, u)
  const route = currents(desert, u, collect)
  const echo = compass(scene, u)
  motes(scene, u, 1470, vec(), 21, 10, 0)
  const ui = new UI(state, sound, follow, action)
  const isPlaying = () => state.mode === 'play' || state.mode === 'free'
  const input = new Input(canvas, {
    action,
    orbit(dx, dy) {
      if (!isPlaying() || ui.menuOpen) return
      state.aim = false
      follow.orbit(dx, dy)
    },
    zoom(d) {
      if (isPlaying()) follow.zoom = clamp(follow.zoom + d, -2.31, 4.28)
    },
  })
  const tides = tideJourney({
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
  })
  let last = performance.now(),
    lastSave = 0,
    contextLost = false
  const smallGPU = matchMedia('(pointer:coarse)').matches
  let tier = 0,
    slow = 0,
    fast = 0,
    cooldown = 1.4
  const takeoff = vec(),
    origin = vec(),
    startCam = vec(),
    startQuat = new THREE.Quaternion(),
    targetQuat = new THREE.Quaternion()
  // Keep a playable bookmark from the instant the last tower answers. A phone
  // may evict its tab during the cinematic before the player chooses to explore.
  const returnPoint = { x: towers[2].x, z: towers[2].z + 5, yaw: 2.61 }
  function checkpoint() {
    if (state.tide) {
      if (!isPlaying()) return
      state.tide.record(state, pos, follow.yaw)
      store('tides', state.book)
      lastSave = state.clock
      return
    }
    if (!isPlaying() || state.clock < 1 || (state.travel < 6 && state.stage === 0)) return
    const { stage, clock, collection, travel } = state
    const finished = stage === 3 && state.mode === 'play'
    const inGate = !finished && state.rest > 0 && stage > 0
    const at = finished ? returnPoint : inGate ? routePoint(stage, 0.073) : pos
    const yaw = finished
      ? at.yaw
      : inGate
        ? Math.atan2(at.x - towers[stage].x, at.z - towers[stage].z)
        : follow.yaw
    const save = {
      stage,
      clock,
      travel,
      collection: [...collection],
      x: at.x,
      z: at.z,
      yaw,
      day: finished ? 4 : state.day,
    }
    store('checkpoint', save)
    state.saved = save
    lastSave = clock
  }
  function start(load) {
    tides.exit()
    if (state.book.last !== -1) {
      state.book.last = -1
      store('tides', state.book)
    }
    const s = load ? state.saved : null
    if (!s) {
      state.saved = null
      store('checkpoint', null)
    }
    sound.clearEnding()
    trails.clear()
    state.stage = s?.stage || 0
    const free = state.stage === 3
    state.day = free ? (Number.isFinite(s?.day) ? clamp(s.day, 0, 5) : 4) : state.stage
    state.clock = s?.clock || 0
    state.travel = s?.travel || 0
    lastSave = state.clock
    state.age = 100
    state.intro = s ? 0 : 1
    state.collection = new Set(s?.collection || [])
    state.aim = false
    state.finale = 0
    state.rest = 0
    ui.messageUntil = 0
    if (s) player.reset(s.x, s.z, s.yaw)
    else player.reset()
    player.canSoar = free && state.collection.size === feathers.length
    follow.vertical = pos.y
    follow.targetYaw = follow.yaw = s?.yaw || 0
    follow.pitch = follow.pitchGoal = 0.13
    follow.manual = 0
    follow.zoom = 0
    ui.scene(free ? 'free' : 'play')
    if (free) ui.exploreHint()
    else ui.showArea()
    sound.pause(false)
    sound.start()
    if (!sound.enabled) ui.flash('已静音　·　点右上角喇叭开声', 3.5)
    sound.effect('start', player)
    sound.whaleTime = 5.6
    if (s && !free) follow.lookAt(pos, towers[state.stage])
  }
  // Answering a bell draws the traveler through its opening. The camera
  // catches up behind the air current before free movement resumes.
  function throughGate(dt) {
    const s = state.age
    const from = towers[state.stage - 1],
      to = towers[state.stage]
    if (!from || !to) return
    const direction = Math.atan2(from.x - to.x, from.z - to.z)
    const k = smooth(0.45, 2.1, s),
      lift = smooth(0.36, 1.94, s)
    const forward = Math.max(0, s - 1.96)
    const advance = forward * forward * (17.3 - 6.7 * forward)
    const c = cos(direction),
      d = sin(direction)
    pos.x = mix(takeoff.x, from.x, k) - advance * d
    pos.z = mix(takeoff.z, from.z, k) - advance * c
    const y = from.y + 10.65 * (1 + (state.stage - 1) * 0.111)
    pos.y = mix(takeoff.y, y, lift) + 0.74 * forward
    const dir =
      dist(takeoff, from) > 0.22 ? Math.atan2(takeoff.x - from.x, takeoff.z - from.z) : direction
    const angle = dir + turn(dir, direction) * smooth(0.89, 2.07, s)
    player.yaw += turn(player.yaw, angle) * (1 - Math.exp(-dt * 5))
    player.air = smooth(0.35, 0.77, s)
    player.grounded = s < 0.35
    player.glide = smooth(0.5, 1.29, s)
    player.speed = mix(player.speed, 11.5 * lift, 1 - Math.exp(-dt * 7.8))
    player.airtime = player.air
    player.velocity.set(-11.5 * d, 0.93, -11.5 * c)
    player.slide = 0
    player.lean = 0
    player.call = 1 - smooth(0.33, 1.04, s)
    player.land = 0
    player.updraft = 1.83
    player.boost = 2.11
    if (s >= 0.51 && s - dt < 0.51) {
      sound.effect('launch', player)
      trails.event('launch', player, state.t)
    }
    if (s >= 0.9 && s - dt < 0.9) {
      follow.targetYaw = follow.yaw + turn(follow.yaw, direction)
      follow.pitchGoal = 0.098
      follow.manual = 2.34
    }
  }
  function destination() {
    if (state.tide) return state.tide.target
    if (state.stage < 3) return towers[state.stage]
    let found = null,
      min = Infinity
    for (let i = 0; i < route.list.length; i++) {
      if (state.collection.has(i)) continue
      const q = route.list[i].pt,
        d = dist(q, pos)
      if (d < min) {
        found = q
        min = d
      }
    }
    return found
  }
  function collect(i) {
    sound.effect('pickup', player, state.collection.size - 1)
    trails.event('pickup', player, state.t)
    ui.progress()
    if (state.collection.size === 1) ui.flash('拾得星羽　·　风会推你一程')
    if (state.collection.size === feathers.length) {
      if (state.mode === 'free') ui.exploreHint()
      else ui.flash('星羽集齐　·　小鲸听见了你', 3.85)
      sound.call(1, 0.33, 0.128)
    }
    checkpoint()
  }
  function onEvent(name) {
    sound.effect(name, player)
    trails.event(name, player, state.t)
    if (name === 'sing') {
      if (state.tide) return tides.sing()
      const target = destination()
      echo.ping(pos, target)
      if (!towers[state.stage]) {
        if (target) {
          follow.lookAt(pos, target)
          ui.flash('最近的星羽　·　' + Math.round(dist(pos, target)) + ' 米', 1.89)
        } else sound.call(1, 0.42, 0.105, 0.41)
        return
      }
      if (dist(pos, target) <= 13.4) {
        state.stage++
        state.age = 0
        state.aim = true
        state.rest = 2.86
        takeoff.copy(pos)
        player.jumpBuffer = 0
        ui.progress()
        sound.effect('tower', player, state.stage - 1)
        trails.event('tower', player, state.t)
        ui.flash('风塔已唤醒　·　' + state.stage + ' / 3', 2.68)
        if (state.stage === 3) {
          state.finale = 0
          checkpoint()
          origin.copy(pos)
          startCam.copy(camera.position)
          startQuat.copy(camera.quaternion)
          sound.sunrise()
          ui.scene('ride')
          input.clear()
        } else checkpoint()
      } else {
        follow.lookAt(pos, target)
        if (!ui.menuOpen) ui.flash('风塔　·　' + Math.round(dist(pos, target)) + ' 米', 1.76)
      }
    } else if (name === 'launch' && state.stage === 0) {
      ui.flash(matchMedia('(pointer:coarse)').matches ? '长按羽翼，乘风滑翔' : '长按空格，乘风滑翔', 2.48)
    }
  }
  function menu(open) {
    if (open === ui.menuOpen) return
    input.clear()
    ui.dialog(open)
    sound.pause(open)
    if (open) checkpoint()
    else if (sound.enabled) sound.start()
    last = performance.now()
  }
  function action(name, code) {
    if (contextLost) return true
    if (name === 'map' || (ui.mapOpen && name === 'pause')) {
      if (state.mode === 'ride') return true
      if (ui.mapOpen) {
        ui.map(false)
        if (!ui.menuOpen) sound.pause(false)
      } else {
        checkpoint()
        input.clear()
        sound.pause(true)
        ui.map(true)
      }
      last = performance.now()
      return true
    }
    if (name === 'voyage' || name === 'desert') {
      if (name === 'voyage' && !available(state.book, code)) return true
      if (ui.mapOpen) ui.map(false)
      if (ui.menuOpen) menu(false)
      input.clear()
      if (name === 'voyage') tides.start(code)
      else start(true)
      last = performance.now()
      return true
    }
    if (ui.mapOpen) return true
    if (name === 'fullscreen') {
      try {
        const promise = fullscreen()
        promise?.catch(() => ui.flash('此浏览器不支持全屏'))
      } catch {}
      return true
    }
    if (ui.menuOpen) {
      if (name === 'resume' || name === 'pause') menu(false)
      else if (name === 'restart') {
        menu(false)
        if (state.tide) tides.start(state.tide.level, true)
        else start(false)
      } else if (name === 'mute') ui.toggleMute()
      return true
    }
    if (name === 'mute') {
      ui.toggleMute()
      return true
    }
    if (name === 'pause' && (isPlaying() || state.mode === 'title')) {
      menu(true)
      return true
    }
    if (state.mode === 'title') {
      if (
        name === 'key' &&
        !['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          code,
        )
      )
        return
      if (['enter', 'jump', 'key', 'press', 'sing'].includes(name)) {
        if (state.book.last >= 0 || state.tidalLink)
          tides.start(state.book.last >= 0 ? state.book.last : firstUnfinished(state.book))
        else start(true)
      }
      return true
    }
    if (state.mode === 'after') {
      if (name === 'next' || name === 'enter') {
        const level = state.tide ? Math.min(2, state.tide.level + 1) : firstUnfinished(state.book)
        tides.start(level)
        return true
      }
      if (state.tide) {
        if (name === 'roam') tides.start(state.tide.level)
        if (name === 'again') action('map')
        return true
      }
      if (name === 'again') {
        input.clear()
        start(false)
      }
      if (name === 'roam') {
        input.clear()
        player.reset(returnPoint.x, returnPoint.z, returnPoint.yaw)
        player.canSoar = state.collection.size === feathers.length
        sound.clearEnding()
        state.day = 4
        state.age = 30
        state.rest = 0
        state.finale = 0
        follow.vertical = pos.y
        follow.yaw = follow.targetYaw = player.yaw
        follow.manual = 0
        follow.pitch = follow.pitchGoal = 0.13
        ui.scene('free')
        ui.exploreHint()
        checkpoint()
      }
      return true
    }
    if (state.mode === 'ride') {
      if (name === 'skip' || name === 'pause' || name === 'enter') finish()
      return true
    }
    if (name === 'hide') ui.toggleHUD()
    if (state.rest > 0) return true
    if (name === 'jump') player.jump()
    if (name === 'sing') player.sing(state.t)
    if (name === 'center') {
      if (state.tide?.target) return tides.aim()
      const goal = destination()
      if (goal) follow.lookAt(pos, goal)
      else {
        follow.targetYaw = player.yaw
        follow.pitchGoal = 0.19
      }
    }
  }
  function finish() {
    if (state.mode !== 'ride') return
    if (state.tide) return tides.finish()
    if (state.finale < 16.1) {
      state.finale = 16.12
      finalFlight(0)
    }
    state.finale = 16.3
    state.day = 4
    const mins = Math.floor(state.clock / 60),
      seconds = Math.floor(state.clock % 60)
    get('#result').textContent =
      '唤醒三座风塔　·　星羽 ' +
      state.collection.size +
      ' / 12　·　' +
      mins +
      '′ ' +
      String(seconds).padStart(2, '0') +
      '″'
    ui.scene('after')
  }
  function finalFlight(dt) {
    state.finale += dt
    const s = state.finale,
      v = smooth(0.36, 15.85, s)
    const fly = smooth(1.5, 14.7, s)
    const high = smooth(0.45, 8.5, s)
    state.day = mix(2, 3, smooth(0, 3.71, s)) + smooth(6.33, 14.76, s)
    pos.set(
      origin.x - 42 * fly,
      origin.y + 67 * high + 4.4 * v + 0.63 * sin(s * 1.17) * v,
      origin.z - 124 * fly,
    )
    player.glide = smooth(0.51, 1.86, s)
    player.air = player.glide
    player.call = 1 - smooth(0.32, 2.26, s)
    player.speed = damp(player.speed, 12 * fly, 1.74, dt)
    player.yaw = damp(player.yaw, 0.26, 2.26, dt)
    const a = mix(-0.5, 0.11, high)
    const d = mix(8, 16, v)
    camera.position.set(pos.x + d * sin(a), pos.y + 1.5 + 2.15 * v, pos.z + d * cos(a))
    camera.position.lerpVectors(startCam, camera.position, smooth(0, 2.62, s))
    camera.lookAt(pos.x - 1.5 * v, pos.y + 1.18 + v * 1.43, pos.z - 2.25)
    targetQuat.copy(camera.quaternion)
    camera.quaternion.slerpQuaternions(startQuat, targetQuat, smooth(0, 2.62, s))
    camera.fov = damp(camera.fov, 53.7, 1.6, dt)
    camera.updateProjectionMatrix()
    if (s > 16.18) finish()
  }
  function resize() {
    if (contextLost || !innerWidth || !innerHeight) return
    const budget = smallGPU ? 1730000 : 3720000
    const base = Math.min(
      devicePixelRatio,
      smallGPU ? 2 : 1.74,
      Math.sqrt(budget / (innerWidth * innerHeight)),
    )
    const ratio = base * [1, 0.79, 0.63, 0.52][tier]
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth, innerHeight, false)
    u.uViewport.value.set(canvas.width, canvas.height)
    glass.resize(canvas.width, canvas.height, tier < 2 ? 4 : 0)
    if (ui.menuOpen || ui.mapOpen) draw()
  }
  function update(dt) {
    state.t += dt
    state.age += dt
    const t = state.t,
      stage = state.stage
    const voyage = state.tide
    const target = voyage ? voyage.target || endPoint : towers[stage] || endPoint
    const d = dist(pos, target)
    const ang = turn(follow.yaw, Math.atan2(pos.x - target.x, pos.z - target.z))
    const play = isPlaying()
    if (play) {
      player.canSoar = voyage
        ? voyage.level === 1 || voyage.complete
        : state.mode === 'free' && state.collection.size === feathers.length
      state.intro = damp(state.intro, 0, 2.62, dt)
      state.clock += dt
      state.rest = Math.max(0, state.rest - dt)
      state.travel += player.speed * dt
      input.poll(dt)
      const steps = Math.ceil(dt * 90)
      if (voyage) tides.move(dt, steps)
      else if (state.rest > 0) throughGate(dt)
      else for (let i = 0; i < steps; i++) player.update(dt / steps, input, follow.yaw)
      if (!voyage && stage < 3) {
        const from = stage ? towers[stage - 1] : { x: 0, z: 0 }
        const goal = stage + smooth(0.52, 0.97, 1 - d / dist(from, target)) * 0.36
        state.day = damp(state.day, goal, 0.7, dt)
        if (stage > 0 && state.age >= 2.83 && state.aim) {
          follow.lookAt(pos, target)
          state.aim = false
        }
        if (stage > 0 && state.age >= 3.15 && state.age - dt < 3.15) ui.showArea()
      } else if (!voyage) state.day = (state.day + dt / 48) % 5
      if (state.clock - lastSave > 5) checkpoint()
    }
    if (state.mode === 'ride') {
      if (voyage) tides.fly(dt)
      else finalFlight(dt)
    } else if (state.mode !== 'after')
      follow.update(dt, t, player, state.intro, voyage ? -1 : stage, state.age)
    light.update(t, state.day, voyage ? voyage.level + 1 : 0, state.finale)
    const narrow = 1 - smooth(0.45, 1.47, camera.aspect)
    u.uSun.value.x *= 1 - 0.444 * narrow
    u.uSun.value.normalize()
    u.uHero.value.copy(pos)
    u.uGround.value = height(pos.x, pos.z)
    if (voyage) tides.terrain.update(dt, t, player, voyage, state.finale)
    else {
      route.update(dt, t, player, state.collection, play)
      places.update(dt, t, player, stage, state.age)
      terrain(pos)
      plants(pos)
    }
    echo.update(dt, t)
    trails.update(dt, t, player)
    sound.update(dt, t, player, state.day, 1 - smooth(5, 51, d), -sin(ang), state.mode !== 'title')
    pods.update(dt, t, pos, state.day, state.intro, voyage && voyage.level < 2 ? 0 : state.finale, narrow)
    pods.follow(
      dt,
      t,
      player,
      play && (voyage ? voyage.complete : state.collection.size === feathers.length),
    )
    hero.animate(t, dt, player)
    camera.updateMatrixWorld()
    ui.update(player, camera, destination())
  }
  function draw() {
    renderer.info.reset()
    shadow(pos)
    if (state.tide) tides.terrain.reflect(tier)
    glass.draw()
  }
  function render(dt) {
    if (!ui.menuOpen && !ui.mapOpen) {
      update(dt)
      draw()
    } else ui.update(player, camera)
  }
  function adapt(elapsed) {
    if (ui.menuOpen || ui.mapOpen || document.hidden) return
    cooldown = Math.max(0, cooldown - elapsed)
    if (cooldown > 0 || elapsed > 0.75) return
    slow = clamp(slow + (elapsed > 1 / 34 ? 1 : -1), 0, 52)
    fast = clamp(fast + (elapsed < 1 / 52 ? 1 : -4), 0, 660)
    const next = slow > 25 ? tier + 1 : fast > 562 ? tier - 1 : tier
    if (next !== tier && next >= 0 && next <= 3) {
      tier = next
      cooldown = 2
      slow = fast = 0
      resize()
    }
  }
  function tick(now) {
    adapt((now - last) * 0.001)
    const dt = clamp((now - last) * 0.001, 0, 0.08333)
    last = now
    if (!document.hidden && !contextLost) render(dt)
    requestAnimationFrame(tick)
  }
  addEventListener('resize', resize)
  addEventListener('pagehide', checkpoint)
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    contextLost = true
    input.clear()
    if (isPlaying()) menu(true)
    sound.pause(true)
    loading.querySelector('p').textContent = '正在恢复画面。若长时间未恢复，请重新加载。'
    loading.querySelector('button').hidden = false
    loading.classList.remove('ready')
  })
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false
    last = performance.now()
    input.clear()
    resize()
    if (!ui.menuOpen && !ui.mapOpen && !document.hidden) sound.pause(false)
    loading.querySelector('button').hidden = true
    loading.classList.add('ready')
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      input.clear()
      if (isPlaying()) menu(true)
      sound.pause(true)
    } else {
      last = performance.now()
      if (!ui.menuOpen && !ui.mapOpen && !contextLost) {
        sound.pause(false)
        sound.start()
      }
    }
  })
  resize()
  if (__DEV__)
    window.game = {
      glass,
      scene,
      camera,
      renderer,
      player,
      follow,
      sound,
      route,
      input,
      ui,
      state,
      action,
      draw,
      update,
      pods,
      remains,
      places,
      tides,
      pos,
      u,
      ground,
      towers,
      render,
      set day(v) {
        state.day = v
      },
    }
  tick(last)
  if (!document.hidden) sound.start()
  // On touch devices the first pointerdown may precede user activation.
  // Retry on the gesture that Safari accepts or after an interruption.
  const unlock = (event) => {
    if (event.target?.closest?.('#mute')) return
    if (!ui.menuOpen && !ui.mapOpen && !contextLost && !document.hidden) sound.unlock()
  }
  for (const event of ['pointerup', 'touchend', 'click', 'keydown'])
    addEventListener(event, unlock, { passive: true })
  requestAnimationFrame(() => {
    if (!contextLost) loading.classList.add('ready')
  })
}
get('#retry').addEventListener('click', () => location.reload())
try {
  createGame()
} catch (error) {
  console.error(error)
  get('#loading p').textContent = '无法启动 3D 场景。请在支持 WebGL 2 的浏览器中打开，并开启硬件加速。'
  get('#retry').hidden = false
}
