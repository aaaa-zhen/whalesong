import * as THREE from 'three'
import { swifts } from './flock.js'
import { guideWhale, whales } from './whales.js'
import { traveler } from './traveler.js'
import { Sound } from './audio.js'
import { Input } from './input.js'
import { Follow, Motion } from './motion.js'
import { fullscreen, get, retrieve, store, touchScreen, UI } from './ui.js'
import { clamp, cos, damp, dist, mix, sin, smooth, turn, vec } from './math.js'
import { lightRig, shadowPass } from './light.js'
import { lens } from './lens.js'
import { sky } from './sky.js'
import { dunes, ground, height, towers } from './dunes.js'
import { beacons, compass } from './beacons.js'
import { landscape } from './landscape.js'
import { traces } from './traces.js'
import { motes } from './glow.js'
import { ruins } from './ruins.js'
import { bookFrom } from './tide-map.js'

import { companions } from './companions.js'
import { homestead } from './house.js'
import { seas } from './seas.js'
import { setOverSea } from './dunes.js'
import { Voyage } from './tide-map.js'
import { flare } from './glow.js'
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
    saved: null,
    book: bookFrom(null),
    tide: null,
    tidalLink: false,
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
  ruins(desert, u, player.blocks)
  const winds = new THREE.Group()
  desert.add(winds)
  const places = beacons(winds, u, player.blocks)
  const plants = landscape(desert, u, player.blocks)
  const trails = traces(scene, u)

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
  let last = performance.now(),
    lastSave = 0,
    contextLost = false
  const smallGPU = matchMedia('(pointer:coarse)').matches
  let tier = 0,
    slow = 0,
    fast = 0,
    cooldown = 1.4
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
  const names = [
    '',
    '无声之地',
    '巨鲸之下',
    '第一次远行',
    '镜潮莲湾',
    '长风群岛',
    '灯火人间',
    '四季',
    '小小的脚印',
    '漫长的黄昏',
    '空椅子',
    '旧日',
    '鲸歌',
  ]
  const number = '· I II III IV V VI VII VIII IX X XI XII'.split(' ')
  const prompts = [
    '',
    '飞向风塔，在光环旁唱一声',
    '跟着鲸影，去往断桥另一端',
    '迎着风，飞过最后一座塔',
    '向花苞鸣唱，等一声回答',
    '并肩穿过八道风环',
    '在水边点一盏灯',
    '树又开花了',
    '教它唱你们的歌',
    '走慢一点',
    '天亮了',
    '',
    '',
  ]
  const ocean = seas(scene, camera, renderer, u), land = player.blocks
  const family = companions(scene, u)
  let home
  const veil = get('#veil'), spark = flare(scene, 0, 0, 0, 4, 4, 0xffdb93, 1, .8)
  const sunbeam = flare(scene, 0, 0, 0, 8, 8, 0xffdca9, 1, .7)
  const count = 680, particles = new Float32Array(count * 3)
  const dust = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(particles, 3)),
    new THREE.PointsMaterial({
      size: .095,
      color: 0xffe1ae,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  )
  dust.visible = false
  dust.frustumCulled = false
  scene.add(dust)
  const notes = [69, 74, 76, 78, 74, 71]
  // Only the notes are bookmarked, never microphone data.
  let refrain = [], guardian = 0, guide = null, glance = 0, glanceYaw = 0, answering = false
  const key = 'book', saved = retrieve(key)
  let n = 0, p = 0, s = 0, age = 0, biome = -1, v = null, transition = null, notice = '', until = 0
  let memory = saved && Number.isInteger(saved.n) && saved.n >= 1 && saved.n <= 12 ? saved : null
  const total = [0, 0, 0, 0, 5, 8, 3, 4, 2, 2, 1, 1, 1]
  // Interaction, on-screen prompts and the compass share one radius.
  const reach = [0, 13, 13, 13, 12.5, 7, 3.25, 3.25, 3.8, 4, 3.5, 2, 5]
  const pt = (x, z) => vec(x, 0, z)
  // Leave enough room behind the traveler for the full follow camera.
  // Starting inside the last ring puts its flare in front of the whale.
  const beyondTower = (from, to) => {
    const t = 10 / dist(from, to)
    return pt(mix(from.x, to.x, t), mix(from.z, to.z, t))
  }
  const stops = {
    6: [pt(-2, -11), pt(-2.88, -15.12), pt(-.56, -22)],
    7: [pt(4.1, -18.5), pt(-2.88, -15.12), pt(3.25, -22.55), pt(-.56, -22)],
    8: [pt(0, -16), pt(0, -27)],
    9: [pt(-.61, -29), pt(-.61, -66)],
    10: [pt(-.56, -22)],
    11: [pt(-.61, -65)],
    12: [ground(0, -38)],
  }
  const film = () => n === 12 && p > 0
  const sitting = () => n === 6 && p === 3 || n === 7 && p === 4 || n === 10 && p === 1 || film()
  const canJump = () => n >= 1 && n <= 8 && !sitting() && !(n === 8 && p === 2)
  const flightHint = () => touchScreen.matches ? '长按羽翼，左侧上滑前进' : '按住空格和 W，飞向风塔'
  const goal = () => !n ? null : n < 4 ? towers[n - 1] : v ? v.target : stops[n][p]
  const hint = (line, duration = 2.5) => {
    notice = line
    until = state.t + duration
  }
  function checkpoint() {
    if (!n || !isPlaying()) return
    // During a fade resume at the next entrance, not at the last autosave
    // before the tower answered. The two chapters have different spawns.
    memory = transition
      ? { n: n + 1, p: 0, refrain }
      : { n, p: n === 12 ? 0 : p, x: pos.x, z: pos.z, refrain }
    if (!transition && player.canSoar && (player.sailing || player.grounded)) memory.y = pos.y
    store(key, memory)
    lastSave = state.t
  }
  function title() {
    get('#start-label').textContent = memory?.finished
      ? '再走一遍'
      : memory
      ? '继续 · ' + names[memory.n]
      : '开始旅程'
    get('#tide-entry span').textContent = '拾忆　·　十二章'
    get('#tide-entry use').setAttribute('href', '#i-map')
  }
  title()
  function showObjective() {
    const objective = get('.goal')
    if (n) {
      const chapter = document.createElement('span')
      chapter.textContent = number[n] + '　' + names[n]
      objective.replaceChildren(chapter, guidance(true) || prompts[n])
    } else objective.textContent = '靠近光点再鸣唱。用罗盘找回方向。'
  }
  const menu = (on) => {
    input.clear()
    ui.dialog(on)
    sound.pause(on)
    if (on) {
      checkpoint()
      showObjective()
      get('#restart').textContent = '重走本章'
      for (const label of document.querySelectorAll('.flight-label')) {
        label.textContent = !n || player.canSoar ? '跳跃 · 飞行' : '跳跃 · 滑翔'
        label.hidden = label.nextElementSibling.hidden = !!n && !canJump()
      }
    }
  }
  function map(on) {
    input.clear()
    ui.map(on)
    sound.pause(on || ui.menuOpen)
    if (!on) return
    const list = get('#map-list')
    list.replaceChildren()
    for (let i = 1; i <= 12; i++) {
      const row = document.createElement('button')
      row.innerHTML = '<b>' + number[i] + '</b><strong>' + names[i] + '</strong>'
      if (i === (n || memory?.n)) row.classList.add('here')
      row.onclick = () => {
        map(false)
        if (ui.menuOpen) menu(false)
        start(i)
      }
      list.append(row)
    }
  }
  function aim(immediate = false) {
    const q = goal()
    if (!q) return
    follow.lookAt(pos, q)
    if (n === 5) follow.pitchGoal = .06 - clamp((q.y - pos.y - 1) * .014, -.18, .25)
    if (immediate) {
      player.yaw = follow.yaw = follow.targetYaw
      follow.pitch = follow.pitchGoal
    }
  }
  function season() {
    state.day = [.92, .1, 1.7, 3.2, 3.7][p]
    sound.region([0, 1, 0, 2, 2][p])
  }
  function start(chapter, load = null) {
    input.clear()
    trails.clear()
    sound.pause(false)
    sound.start()
    const melody = load?.refrain ?? (chapter > 4 ? memory?.refrain : null)
    refrain = Array.isArray(melody) ? melody.filter((x) => notes.includes(x)).slice(0, 3) : []
    guardian = glance = glanceYaw = 0
    answering = false
    player.gaze = 0
    dust.visible = false
    ui.clean = false
    n = chapter
    age = s = until = 0
    transition = null
    p = clamp(load?.p | 0, 0, total[n])
    if (n === 8) p = Math.min(1, p)
    if (n === 12) p = 0
    // Cover the previous frame until the new chapter begins fading in.
    veil.style.opacity = '1'
    document.body.classList.remove('silent')
    document.body.dataset.chapter = n
    biome = n === 5 ? 1 : n === 11 ? 2 : n >= 4 && n <= 10 ? 0 : -1
    desert.visible = biome < 0
    winds.visible = n <= 3
    setOverSea(!desert.visible)
    const blocks = ocean.show(biome)
    if (n >= 6 && n <= 11) home ??= homestead(scene, u)
    player.blocks = n <= 3
      ? land
      : n === 4 || n === 5
      ? blocks
      : [6, 7, 8, 10].includes(n)
      ? [{ x: -6, z: -19, r: 3, top: 8 }, { x: 5.1, z: -19.4, r: .56, top: 7 }]
      : []
    v = n === 4 || n === 5 ? new Voyage(biome, { marks: Array.from({ length: p }, (_, i) => i) }) : null
    state.tide = v
    state.stage = n < 4 ? n - 1 : 0
    state.age = 0
    state.day = [0, 4, .7, 2, 1, 1, .48, .92, 1.13, 1.69, 3.2, 3, 4][n]
    if (n === 7) season()
    else sound.region(n < 4 || n === 12 ? -1 : n === 5 ? 1 : n >= 9 ? 2 : 0)
    sound.whaleTime = n === 2 ? 1.5 : 18
    const spawn = n === 2 || n === 3
      ? beyondTower(towers[n - 2], towers[n - 1])
      : n === 7 || n === 8 || n === 10
      ? pt(0, -9)
      : pt(n === 9 || n === 11 ? -.61 : 0, 0)
    const good = load && Number.isFinite(load.x) && Math.abs(load.x) < 293 && Number.isFinite(load.z) &&
      load.z >= -744 && load.z <= 102
    const entry = sitting() ? stops[n][p - 1] : good ? load : spawn
    player.reset(entry.x, entry.z, 0)
    player.sit = 0
    player.look = 0
    player.ageing = n >= 9 ? (n === 9 ? .55 : .97) : 0
    player.speedLimit = ({ 1: 4.8, 6: 5, 7: 4.6, 8: 5, 9: 5, 10: 2.9, 11: 4.7, 12: 2.95 })[n] || Infinity
    hero.visible(true)
    hero.root.scale.setScalar(n === 1 ? .68 : n === 2 ? .84 : 1)
    v?.choose(pos)
    player.canSoar = n <= 3 || n === 5
    if (n <= 3) {
      player.flightTower = goal()
      player.flightHeight = [0, 12, 15, 18][n]
      player.flightSpeed = [0, 12, 16, 18][n]
    }
    player.flightGate = n === 5 ? v.target : null
    if (good && player.canSoar) player.restoreHeight(load.y)
    pods.reset(pos)
    guide = n === 2 || n === 3 ? guideWhale(pods.whale, pos, goal(), n === 3) : null
    follow.manual =
      follow.tower =
      follow.zoom =
      follow.yaw =
      follow.targetYaw =
        0
    follow.distance = 7.6
    follow.vertical = pos.y
    follow.pitch = follow.pitchGoal = .12
    if (n < 6 || n === 12) aim(true)
    if ((n === 2 || n === 3) && !good) {
      player.launch(14)
      player.updraft = 3.2
    }
    family.update(0, state.t, player, 0, 0, 0)
    ui.scene('play')
    get('#folio').textContent = number[n] + '　' + names[n]
    get('#number').textContent = number[n]
    ui.area.textContent = names[n]
    get('#intent').textContent = n === 1 ? flightHint() : prompts[n]
    ui.areaUntil = state.t + 3.55
    ui.chapter.classList.add('show')
    get('.center').setAttribute('aria-label', '朝向前路')
    get('.jump').hidden = !canJump()
    get('.jump').setAttribute('aria-label', player.canSoar ? '轻点跳跃，长按飞行' : '轻点跳跃，长按滑翔')
    if (n !== 10 && n !== 12) echo.ping(pos, goal(), n === 5)
    else echo.ping(pos, null)
    if (n < 9) sound.effect('start', player)
    checkpoint()
    if (v?.complete || n === 11 && p === 1 || n === 9 && p === 2) next(1)
  }
  function next(wait = 1.4) {
    if (transition) return
    transition = { age: 0, wait }
    checkpoint()
  }
  function advance() {
    p++
    get('.jump').hidden = !canJump()
    s = 0
    until = 0
    if (sitting()) {
      if (n !== 12) {
        pos.x = -.56
        pos.z = -22
        pos.y = 0
      }
      player.yaw = 0
      player.velocity.set(0, 0, 0)
      player.speed = 0
      player.glide = 0
      player.air = 0
      follow.targetYaw = 0
      follow.pitchGoal = .12
      follow.manual = 0
    }
    if (film()) {
      input.clear()
      document.body.classList.add('silent')
      ui.tracker.style.opacity = 0
    }
    checkpoint()
  }
  function tone(note, delay = 0, pan = 0, vol = .11) {
    if (sound.ctx && sound.enabled) sound.chime(note, vol, pan, delay)
  }
  function onEvent(name) {
    sound.effect(name, player)
    trails.event(name, player, state.t)
    if (name !== 'sing') return
    const q = goal(), d = q ? dist(pos, q) : Infinity
    echo.ping(pos, q, n === 5 || (n <= 3 && player.sailing))
    if (n >= 4 && n <= 9 && (n !== 4 || p > 0 || d < 14)) {
      const response = notes[(sound.songNote + 5) % 6]
      if (n === 4 && refrain.length < 3) refrain.push(response)
      tone(response + 7, .72, .38, .12)
      tone(response + 12, 1.12, .36, .067)
      if (n === 8 && p < 2) {
        const heard = refrain.length ? refrain : [69, 74, 76]
        heard.forEach((note, i) => tone(note + 12, 1.1 + i * .38 + (i === 2 ? .19 : 0), -.31, .062))
      }
    }
    if (transition) return
    if (n <= 3) {
      if (d > reach[n]) {
        aim()
        if (n === 2 && guardian <= 0) {
          if (player.updraft < .5 && pos.y - height(pos.x, pos.z) < 5) {
            player.launch(12)
            player.updraft = 3.4
          }
          guardian = 4.2
          sound.call(0, -.3, .093, .31)
        }
        return
      }
      sound.effect('tower', player, n - 1)
      trails.event('tower', player, state.t)
      state.stage = n
      state.age = 0
      player.launch(12)
      next(n === 3 ? 4 : 2)
    } else if (n === 4 && d <= reach[n]) mark()
    else if (n === 5 || n === 4) aim()
    else if (n === 6 || n === 7) {
      if (sitting()) {
        if (s > 2.4) next(.75)
        return
      }
      if (d > reach[n]) {
        aim()
        return
      }
      advance()
      if (n === 7) season()
      tone(62 + 2 * p)
      tone(69 + 2 * p, .26)
    } else if (n === 8 && p < 2) {
      if (d > reach[n]) {
        aim()
        return
      }
      advance()
      if (p === 2) {
        follow.pitchGoal = -.19
        follow.targetYaw = 0
        next(7.3)
      }
    } else if (n === 9) {
      if (d > reach[n]) {
        aim()
        return
      }
      if (dist(pos, family.partner.pos) > 3.1) {
        hint('等一等身后的脚步')
        return
      }
      advance()
      if (p === 2) next(3)
      else {
        follow.targetYaw = 0
        follow.manual = 0
      }
    } else if (n === 10) {
      if (!p && d <= reach[n]) advance()
      else if (p && s > 4) hint('向前走，离开这里', 3.8)
      else if (!p) aim()
    } else if (n === 12 && d <= reach[n]) advance()
    else aim()
  }
  function mark() {
    const i = v.focus
    if (i < 0) return
    v.mark(i, pos, state.t)
    sound.answer(v.level, i)
    trails.event('tower', player, state.t)
    player.boost = 1.9
    advance()
    if (v.complete) {
      next(2.25)
      return
    }
    if (n === 5) player.flightGate = v.target
    echo.ping(pos, v.target, n === 5)
    aim()
  }
  function action(name, code) {
    if (ui.mapOpen) {
      if (name === 'map' || name === 'pause') map(false)
      return true
    }
    if (name === 'map') {
      map(true)
      return true
    }
    if (name === 'mute') {
      ui.toggleMute()
      return true
    }
    if (name === 'fullscreen') {
      fullscreen()?.catch(() => hint('请横屏游玩'))
      return true
    }
    if (ui.menuOpen) {
      if (name === 'pause' || name === 'resume') menu(false)
      if (name === 'restart' && n) {
        menu(false)
        start(n)
      }
      return true
    }
    if (state.mode === 'after') {
      if (name === 'again' || name === 'enter') location.reload()
      return true
    }
    if (name === 'pause' && !film()) {
      menu(true)
      return true
    }
    if (state.mode === 'title') {
      if (name === 'enter' || name === 'jump') {
        memory && !memory.finished ? start(memory.n, memory) : start(1)
        if (code === 'Space' && canJump()) input.keys.add(code)
      }
      return true
    }
    if (film() && p === 2 && name === 'sing' && s < 10 && s > 1 && state.t - player.lastSong > 1.72) {
      player.lastSong = state.t
      sound.call(1, .22, .12)
      echo.ping(family.cub.pos, null)
    }
    if (film() || transition) return true
    if (name === 'sing') player.sing(state.t)
    if (name === 'jump' && canJump()) player.jump()
    if (name === 'center') aim()
    if (name === 'hide') ui.toggleHUD()
    return false
  }
  function guidance(always = false) {
    const mobile = touchScreen.matches
    const voice = mobile ? '轻点星芒' : '按 E', fly = mobile ? '长按羽翼' : '长按空格'
    const q = goal(), near = q && dist(q, pos) <= reach[n]
    if (transition) return always ? '即将进入「' + names[n + 1] + '」' : ''
    if (!always && (film() || glance > .18)) return ''
    if (!always && state.t < until) return notice
    if (n === 10 && p) return always || s > 7 ? (mobile ? '左侧上滑，起身离开' : '按 W 或 ↑，起身离开') : ''
    if (sitting()) return always || s > 5 ? voice + '，继续前行' : ''
    if (n === 5) return always || age < 12 || s > 7 ? fly + '，向前穿过光环' : ''
    if (n === 11) return always || age > 4 && pos.z > -8 ? '沿着桥走到尽头' : ''
    if (n === 9 && near && dist(pos, family.partner.pos) > 3.1) return '等一等身后的脚步'
    const captions = {
      4: '唤醒潮莲',
      6: ['点灯', '播种', '并肩坐下'][p],
      7: ['听春风', '听蝉鸣', '点秋灯', '一起看雪'][p],
      8: ['教它鸣唱', '送它乘风'][p],
      9: '一起听风',
      10: '坐一会儿',
      12: '唱最后一曲',
    }
    if (near) return voice + '，' + (captions[n] || '唤醒风塔')
    if (n === 1 && player.sailing && !always) {
      if (input.hold && player.speed < .6) return mobile ? '按住羽翼，左侧上滑前进' : '按住空格，再按 W 前进'
      if (age < 14) return input.hold ? '松开缓降，靠近风塔' + voice : fly + '，继续飞行'
    }
    if (n === 1 && (always || age < 14)) {
      return (mobile ? '左侧移动，' : 'WASD 移动，') + fly + '起飞'
    }
    if (n === 2 && (always || age < 11)) return voice + '唤鲸，' + fly + '飞行'
    if (always) return voice + '，' + (captions[n] || '唤醒风塔')
    if (n === 10 && age < 10 || n === 12 && age < 10) return ''
    if (n >= 6 && n < 9 && s > 3.6) return '走近光点，' + voice
    return age > 8 && state.t - player.lastSong > 8 && (age % 19) < 12 ? voice + '，让歌声指路' : ''
  }
  function walk(dt) {
    input.poll(dt)
    if (n === 10 && p === 1 && s > 3 && input.y > .3 && !transition) {
      next(2.5)
      player.look = 0
      player.yaw = 0
    }
    if (n === 10 && p === 1 && transition) {
      player.sit = damp(player.sit, 0, 4, dt)
      player.update(dt, { x: 0, y: smooth(.44, 1.34, transition.age), hold: false }, 0)
      return
    }
    if (sitting() || n === 8 && p === 2 || n === 9 && p === 2) {
      player.sit = damp(player.sit, sitting() ? 1 : 0, 4, dt)
      player.call = Math.max(0, player.call - dt * 1.34)
      player.speed = 0
      player.look = sitting() && n !== 12 ? -.48 * smooth(1, 2.6, s) * (1 - smooth(3, 5, s)) : 0
      if (n === 8 && p === 2) player.gaze = .37
      return
    }
    if (transition) {
      input.x = input.y = 0
      input.hold = false
    }
    if (n === 5 && v.target && follow.manual <= 0 && input.y > .4 && Math.abs(input.x) < .18) {
      const q = v.target, delta = turn(follow.targetYaw, Math.atan2(pos.x - q.x, pos.z - q.z))
      if (dist(pos, q) > 8 && Math.abs(delta) < 1) follow.targetYaw += delta * (1 - Math.exp(-3.7 * dt))
    }
    const steps = Math.max(1, Math.ceil(dt * 90))
    for (let j = 0; j < steps; j++) player.update(dt / steps, input, follow.yaw)
    if (n === 5 && v.contact(player, false) >= 0) mark()
    if (n === 9 || n === 11) {
      // Don't let a fast player miss the one place where we need to wait.
      if (n === 9 && !transition) pos.z = Math.max(pos.z, p === 0 ? -30.4 : -67.4)
      pos.z = clamp(pos.z, -69, 1)
      pos.x = clamp(pos.x, -1.6, 1.6)
      if (input.y > .2 && Math.abs(input.x) < .12 && Math.abs(sin(follow.yaw)) < .28) {
        pos.x = damp(pos.x, -.61, 2.5, dt)
      }
      if (n === 11 && pos.z <= -63 && !p) {
        advance()
        next(1.7)
      }
    }
    if ([6, 7, 8, 10].includes(n)) {
      pos.x = clamp(pos.x, -12, 12)
      pos.z = clamp(pos.z, -32, 2)
    }
    if (n === 9 && dist(pos, family.partner.pos) > 5 && player.speed < 1) {
      player.look = damp(player.look, -.72, 3, dt)
      if (follow.manual <= 0) follow.targetYaw = damp(follow.targetYaw, -.64, 2, dt)
    } else player.look = damp(player.look, 0, 3, dt)
  }
  function direct(dt, t, narrow) {
    const w = pods.whale.root
    if (guide) {
      guardian = Math.max(0, guardian - dt)
      guide(dt, age, pos, sin(Math.PI * guardian / 4.2) ** 2, narrow)
      if (n === 3) {
        const free = !follow.reduced && follow.manual <= 0 && Math.abs(input.x) < .28
        const weight = smooth(3.2, 5.2, age) * (1 - smooth(7.1, 9.8, age))
        glance = damp(glance, free ? weight : 0, 6, dt)
        // Orbit instead of interpolating two camera positions through the
        // player when the whale passes behind. Steering stays camera-independent.
        const bearing = Math.atan2(pos.x - w.position.x, pos.z - w.position.z)
        glanceYaw += turn(glanceYaw, bearing - follow.yaw) * (1 - Math.exp(-7 * dt))
        if (glance > .001) {
          const at = camera.position
          const radius = mix(dist(at, pos), 10.4 + 2.4 * narrow, glance)
          const yaw = follow.yaw + clamp(glanceYaw, -1.65, 1.65) * glance
          at.x = pos.x + radius * sin(yaw)
          at.z = pos.z + radius * cos(yaw)
          at.y = Math.max(height(at.x, at.z) + .8, mix(at.y, pos.y + 3.35, glance))
          const lift = clamp((w.position.y - pos.y) * .18, .2, 2.55)
          const aimUp = Math.atan2(pos.y + 1.8 + lift - at.y, radius)
          const r = camera.rotation
          r.set(mix(r.x, aimUp, glance), yaw, r.z * (1 - glance), 'YXZ')
        }
        if (age > 5.45 && age - dt <= 5.45) sound.call(1, -.65, .071)
      }
    }
    if (n === 8 && p === 2) {
      const climb = smooth(0, 2.36, s)
      const child = family.cub.pos
      spark.visible = true
      spark.position.copy(child)
      spark.position.y += .54
      spark.scale.setScalar(2.1 + s * .83)
      spark.material.uniforms.power.value = .42 + smooth(1.2, 6, s) * 1.36
      if (s >= 3.76 && s - dt < 3.76) tone(88, .02, .14, .06)
      camera.position.lerp(vec(pos.x + 1.4, 1.54, pos.z + 8.7), climb)
      camera.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(.265, .075, 0)), climb)
    }
    if (n === 4 && p === 0) {
      spark.visible = true
      spark.position.set(2.42, 2.45, -53.5)
      spark.material.uniforms.power.value = .73 + .48 * cos(t * 2)
    }
    if (sitting() && !film()) {
      const a = smooth(0, 3.4, s), d = 5.4 + 1.9 * smooth(2, 14, s)
      camera.position.lerp(vec(0, 1.41 + .26 * sin(s * .35), -22 + d), a)
      camera.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.045, 0, 0)), a)
    }
    if (n === 12) {
      pods.calf.root.visible = pods.distant.root.visible = false
      w.visible = p > 0
      if (!p) {
        sunbeam.visible = true
        sunbeam.position.copy(goal())
        sunbeam.position.y += 1.2
        return
      }
      pods.whale.swim(dt, p === 1 ? 1.32 : 1.06, .84)
      if (p === 1) {
        const f = smooth(2.5, 7.5, s), h = smooth(2.5, 5.7, s)
        const a = smooth(0, 5, s)
        camera.position.lerp(vec(pos.x + 8 * a, pos.y + 2 + a * 6, pos.z + 7 + 15 * a), a)
        camera.lookAt(pos.x, pos.y + 1 + 4 * a, pos.z)
        hero.root.scale.setScalar(Math.max(.001, 1 - h))
        hero.visible(h < .99)
        dust.visible = s > 2.25
        for (let i = 0; i < count; i++) {
          const k = i / count, g = clamp((s - 2.3 - k * 1.86) / 3.5)
          const angle = 4 * g + 232 * k, rad = (.34 + 1.9 * g) * sin(99 * i)
          particles[i * 3] = pos.x + rad * cos(angle) + g * (k - .5) * 15
          particles[i * 3 + 1] = pos.y + .88 + sin(i * 1.8) * .63 + g * (7 + sin(angle) * 1.72)
          particles[i * 3 + 2] = pos.z + rad * sin(angle) - g * 4
        }
        dust.geometry.attributes.position.needsUpdate = true
        dust.material.opacity = smooth(2.25, 3.1, s) * (1 - smooth(5.6, 7.2, s))
        w.position.set(pos.x, pos.y + 1 + f * 9, pos.z - 5 * f)
        w.scale.setScalar(.001 + f * 1.73)
        w.rotation.set(.08 * sin(s * .72), .25 + .39 * f, .06 + .15 * sin(f * Math.PI), 'YZX')
        if (s >= 4.65 && s - dt < 4.65) sound.call(0, .03, .16)
        veil.style.background = '#fff6de'
        veil.style.opacity = smooth(7, 8.6, s)
        if (s >= 8.6) {
          advance()
          sound.call(1, -.23, .12, .61)
        }
      } else {
        dust.visible = false
        hero.visible(false)
        const a = smooth(0, 12, s), y = height(0, 0)
        camera.position.set(4 * a, y + 4.1 + 6 * a, 12 + 13 * a)
        camera.lookAt(0, y + 2.28 + a * 2, -7 * a)
        w.scale.setScalar(1.78 + a * 1.24)
        w.position.set(-10 + 13 * a, y + 6.25 + 3.8 * a + .36 * sin(s * 1.6), -6 - 12 * a)
        w.rotation.set(-.14 * sin(Math.PI * a), .27 + 1.25 * a, .08 + .07 * cos(s * .72), 'YZX')
        if (s > 3.12 && s - dt <= 3.12) {
          const heard = refrain.length ? refrain : [69, 74, 76]
          heard.forEach((note, i) => tone(note, i * .38 + (i === 2 ? .19 : 0), -.12, .093))
        }
        if (s > 4.65 && !answering) {
          answering = true
          sound.call(0, .23, .11)
        }
        if (s > 9) player.call = 0
        veil.style.background = s < 4 ? '#fff6de' : '#0a0c15'
        veil.style.opacity = Math.max(1 - smooth(0, 1.6, s), smooth(10.2, 13, s))
        if (s > 13.1) {
          memory = { n: 12, finished: true }
          store(key, memory)
          ui.scene('after')
          get('.after h2').textContent = '沙海鲸歌'
          get('#again').textContent = '回到起点'
          veil.style.opacity = 0
          document.body.classList.add('ended')
        }
      }
    }
  }
  function update(dt) {
    if (state.mode === 'after') return
    const play = isPlaying()
    state.t += dt
    state.age += dt
    age += dt
    s += dt
    const t = state.t
    if (play) {
      if (transition) {
        transition.age += dt
        const f = smooth(transition.wait, transition.wait + 1.2, transition.age)
        veil.style.background = '#131323'
        veil.style.opacity = f
        if (f >= 1) {
          start(n + 1)
          return
        }
      } else if (!film()) veil.style.opacity = 1 - smooth(0, 1.16, age)
      walk(dt)
      if (state.t - lastSave > 4) checkpoint()
    }
    follow.update(dt, t, player, play ? 0 : 1, n < 4 ? n - 1 : -1, age)
    light.update(t, state.day, biome + 1, 0)
    if ([6, 7, 8, 9, 10].includes(n)) {
      light.update(t, state.day, 0)
      u.uSea.value = 1
      if (n === 7 && p === 3 || n === 10) {
        for (const k of ['cLit', 'cEdge', 'cHaze', 'cHorizon', 'cSky', 'cTop', 'cAmbient']) {
          u[k]?.value.lerp(vec(.77, .87, 1), .34)
        }
      }
    }
    if (n === 1 || n === 12) {
      for (
        const k of ['cLit', 'cSand', 'cHalf', 'cShade', 'cHaze', 'cHorizon', 'cMid', 'cTop', 'cAmbient']
      ) u[k].value.lerp(vec(1, .949, .812), .18)
    }
    u.uHero.value.copy(pos)
    u.uGround.value = height(pos.x, pos.z)
    const narrow = 1 - smooth(.45, 1.47, camera.aspect)
    u.uSun.value.x *= 1 - .444 * narrow
    u.uSun.value.normalize()
    if (biome >= 0) ocean.update(dt, t, player, v, 0)
    else {
      places.update(dt, t, player, state.stage, transition ? state.age : Infinity)
      terrain(pos)
      plants(pos)
    }
    echo.update(dt, t)
    trails.update(dt, t, player)
    if ([1, 6, 7, 8, 9, 10, 11, 12].includes(n)) sound.whaleTime = 8
    const vol = [.69, .15, .9, .78, .84, 1, .68, .52, .84, .39, 0, .14, .31][n]
    const m = film() ? (p === 2 ? .77 * (1 - smooth(9, 13, s)) : .13) : vol
    if (sound.ctx && sound.storyVolume !== m) {
      sound.score.gain.setTargetAtTime(m * sound.music, sound.ctx.currentTime, .53)
      sound.storyVolume = m
    }
    sound.update(dt, t, player, state.day, 0, 0, play)
    pods.whale.root.visible = ![1, 8, 9, 10, 11, 12].includes(n)
    pods.calf.root.visible = pods.distant.root.visible = [0, 4, 5].includes(n)
    if (pods.whale.root.visible && !guide) pods.update(dt, t, pos, state.day, play ? 0 : 1, 0, narrow)
    spark.visible = sunbeam.visible = false
    home?.(n, p, s, t, transition ? null : goal(), dt)
    family.update(dt, t, player, n, p, s)
    if (play) direct(dt, t, narrow)
    const quiet = sitting() && s > 2.3 || n === 8 && p === 2 || n === 11
    document.body.classList.toggle('quiet', quiet)
    player.gaze = n === 8 && p === 2 ? .34 : 0
    hero.animate(t, dt, player)
    camera.updateMatrixWorld()
    ui.syncAudio()
    if (play && !film()) {
      ui.chapter.classList.toggle('show', age < 3.55)
      const msg = age < 3.55 ? '' : guidance()
      if (ui.hint.textContent !== msg) ui.hint.textContent = msg
      ui.hint.classList.toggle('show', !!msg)
      if (
        !transition && goal() && glance < .18 && n !== 11 && n !== 12 && n !== 10
      ) ui.point(player, camera, goal(), dist(pos, goal()), state.t - player.lastSong < 4,
        n < 4 ? 10 : n === 5 ? 0 : 1, reach[n])
      else ui.tracker.style.opacity = 0
    }
  }
  // QA_HOOK
  function draw() {
    renderer.info.reset()
    shadow(pos)
    if (biome >= 0) ocean.reflect(tier)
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
  // WebKit can dispatch resize before updating a cached media query.
  // React to the actual change so touch controls are never stranded off.
  touchScreen.addEventListener('change', () => {
    if (ui.clean && touchScreen.matches) ui.toggleHUD()
    if (n === 1) get('#intent').textContent = flightHint()
    if (ui.menuOpen) showObjective()
  })
  addEventListener('pagehide', checkpoint)
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    contextLost = true
    input.clear()
    if (isPlaying() && !ui.menuOpen && !ui.mapOpen) menu(true)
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
      if (isPlaying() && !ui.menuOpen && !ui.mapOpen) menu(true)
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
  tick(last)
  const startAudio = () => {
    if (!ui.menuOpen && !ui.mapOpen && !contextLost && !document.hidden) sound.start()
  }
  // On touch devices the first pointerdown may precede user activation.
  // Retry on the gesture that Safari accepts or after an interruption.
  const unlock = (event) => {
    if (event.target?.closest?.('#mute')) return
    startAudio()
  }
  for (const event of ['pointerup', 'touchend', 'click', 'keydown']) {
    addEventListener(event, unlock, { passive: true })
  }
  requestAnimationFrame(() => {
    if (contextLost) return
    loading.classList.add('ready')
    // Present the title before opening the audio device and building the reverb.
    requestAnimationFrame(startAudio)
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
