import { vec, clamp, dist } from './math.js'
import { towers } from './dunes.js'

export const get = (selector) => document.querySelector(selector)
const doc = document.documentElement,
  body = document.body
const touch = () => matchMedia('(pointer:coarse),(max-width:720px)').matches
function setIcon(id, icon, label, key = '') {
  const el = get(id)
  el.querySelector('use').setAttribute('href', '#i-' + icon)
  el.title = label + ' ' + key
  el.setAttribute('aria-label', label)
}
const safeJSON = (text) => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
export function retrieve(key) {
  try {
    return safeJSON(localStorage.getItem('whalesong.v1.' + key))
  } catch {
    return null
  }
}
export function store(key, object) {
  try {
    if (object == null) localStorage.removeItem('whalesong.v1.' + key)
    else localStorage.setItem('whalesong.v1.' + key, JSON.stringify(object))
  } catch {}
}
export function fullscreen() {
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen
    return exit?.call(document)
  }
  const request = doc.requestFullscreen || doc.webkitRequestFullscreen
  return request?.call(doc)
}
export class UI {
  constructor(state, sound, follow, act) {
    this.state = state
    this.sound = sound
    this.follow = follow
    this.act = act
    this.area = get('#area')
    this.chapter = get('.chapter')
    this.tracker = get('#tracker')
    this.distance = this.tracker.querySelector('span')
    this.hint = get('.hint')
    this.teach = get('#teach')
    this.hud = get('#hud')
    this.confirmUntil = 0
    this.message = ''
    this.messageUntil = 0
    this.highlights = Array.from(document.querySelectorAll('.progress b'))
    this.total = get('#total')
    this.clean = false
    this.menu = get('#menu')
    this.menuOpen = false
    this.caption = get('.caption')
    this.settings()
    const buttons = {
      start: 'enter',
      close: 'resume',
      mute: 'mute',
      fullscreen: 'fullscreen',
      pause: 'pause',
      help: 'pause',
      resume: 'resume',
      again: 'again',
      roam: 'roam',
      skip: 'skip',
      restart: 'restart',
    }
    for (const [id, action] of Object.entries(buttons)) {
      const button = get('#' + id)
      button.addEventListener('click', () => {
        button.blur()
        if (action === 'restart' && performance.now() > this.confirmUntil) {
          this.confirmUntil = performance.now() + 3400
          button.textContent = '再次点击，确认从头开始'
          return
        }
        act(action)
      })
    }
    if (!doc.requestFullscreen && !doc.webkitRequestFullscreen) get('#fullscreen').hidden = true
    function sync() {
      const full = document.fullscreenElement || document.webkitFullscreenElement
      setIcon('#fullscreen', full ? 'restore' : 'full', full ? '退出全屏' : '全屏', 'F')
    }
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
    this.scene('title')
  }
  settings() {
    const s = this.sound,
      f = this.follow
    const prefs = retrieve('settings')
    const music = get('#music'),
      fx = get('#sfx'),
      reduce = get('#reduce')
    if (prefs) {
      music.value = clamp(+prefs.music || 0, 0, 100)
      fx.value = clamp(+prefs.effects || 0, 0, 100)
      s.enabled = prefs.enabled !== false
      reduce.checked = !!prefs.reduced
    } else reduce.checked = matchMedia('(prefers-reduced-motion:reduce)').matches
    this.saveSettings = () => {
      music.nextElementSibling.textContent = music.value
      fx.nextElementSibling.textContent = fx.value
      f.reduced = reduce.checked
      s.set(music.value / 100, fx.value / 100, s.enabled)
      this.syncAudio()
      store('settings', {
        music: +music.value,
        effects: +fx.value,
        enabled: s.enabled,
        reduced: f.reduced,
      })
    }
    this.saveSettings()
    for (const el of [music, fx, reduce])
      el.oninput = () => {
        if (el !== reduce) s.enabled = true
        this.saveSettings()
      }
  }
  syncAudio() {
    const s = this.sound
    const status = !s.enabled ? 'muted' : s.ctx?.state === 'running' ? 'playing' : 'waiting'
    if (this.audioStatus === status) return
    this.audioStatus = status
    const on = status === 'playing'
    setIcon('#mute', on ? 'sound' : 'mute', on ? '静音' : '打开声音', 'M')
    get('#sound-note').textContent = on
      ? '建议佩戴耳机'
      : status === 'muted'
        ? '已静音 · 点喇叭开声'
        : '轻点画面，开启声音'
  }
  toggleMute() {
    const s = this.sound
    // A blocked context is already silent. The first tap should resume it,
    // not save a muted preference by mistake.
    s.enabled = !s.enabled || (!this.menuOpen && s.ctx?.state !== 'running')
    this.saveSettings()
    if (s.enabled && !this.menuOpen) {
      s.pause(false)
      s.start()
    }
  }
  toggleHUD() {
    if (touch()) return
    this.clean = !this.clean
    body.classList.toggle('clean', this.clean)
  }
  scene(mode) {
    body.dataset.scene = this.state.mode = mode
    this.clean = false
    body.classList.remove('clean')
    for (const [id, shown] of Object.entries({
      landing: mode === 'title',
      hud: mode === 'play' || mode === 'free',
      ending: mode === 'after',
      cinema: mode === 'ride',
    })) {
      get('#' + id).inert = !shown
    }
    if (mode === 'title')
      get('#start-label').textContent =
        this.state.saved?.stage === 3 ? '继续探索' : this.state.saved ? '继续旅程' : '开始旅程'
    if (mode === 'after')
      get('#roam').textContent =
        this.state.collection.size === 12 ? '留在沙海，和小鲸一起飞' : '留在沙海，寻找星羽'
    this.hint.classList.remove('show')
    this.chapter.classList.remove('show')
    this.tracker.style.opacity = 0
    this.teach.classList.remove('show')
    this.progress()
  }
  progress() {
    const { stage, collection } = this.state
    this.total.textContent = String(collection.size)
    for (const [i, d] of this.highlights.entries()) {
      d.classList.toggle('done', i < stage)
      d.classList.toggle('next', i === stage)
    }
    get('.progress').setAttribute('aria-label', '已唤醒 ' + stage + ' 座风塔，共 3 座')
  }
  dialog(show) {
    const home = this.state.mode === 'title'
    if (show) {
      const free = home ? this.state.saved?.stage === 3 : this.state.mode === 'free'
      const count = home ? this.state.saved?.collection.length : this.state.collection.size
      get('.goal').textContent = free
        ? count < 12
          ? '鸣唱寻找剩余的星羽，集齐十二枚，和小鲸一起飞。'
          : (touch() ? '长按羽翼' : '长按空格') + '就能和小鲸一起飞，松开缓缓降落。鸣唱时，小鲸会回应你。'
        : '循星羽穿过沙丘，在光环下鸣唱，唤醒三座风塔。'
      get('#menu-title').textContent = home ? '操作说明' : '旅途小憩'
      get('#resume span').textContent = home ? '返回标题' : '继续旅程'
      get('#restart').hidden = home && !this.state.saved
      get('#restart').textContent = '重新开始'
      this.confirmUntil = 0
    }
    this.menuOpen = show
    this.menu.classList.toggle('open', show)
    body.classList.toggle('modal', show)
    this.menu.inert = !show
    for (const id of ['#tools', '#landing', '#hud'])
      get(id).inert = show || (id === '#landing' && !home) || (id === '#hud' && home)
    if (show) {
      get('.dialog').scrollTop = 0
      get('#resume').focus({ preventScroll: true })
    } else document.activeElement?.blur()
  }
  showArea() {
    const stage = this.state.stage
    if (stage >= 3) return
    this.area.textContent = towers[stage].name
    get('#number').textContent = ['I', 'II', 'III'][stage]
    get('#intent').textContent = [
      '沿着星羽前行，在风塔下鸣唱',
      '越过断桥，寻找第二座风塔',
      '借上升气流，飞往最后的风塔',
    ][stage]
    this.chapter.classList.add('show')
    this.areaUntil = this.state.t + 3.62
    this.progress()
  }
  flash(message, time = 2.7) {
    this.message = message
    this.messageUntil = this.state.t + time
  }
  exploreHint() {
    const ready = this.state.collection.size === 12
    const hold = touch() ? '长按羽翼' : '长按空格'
    const guide = touch() ? '轻点星芒' : '按 E 鸣唱'
    this.flash(ready ? hold + '，和小鲸一起飞' : guide + '，找齐星羽和小鲸一起飞', 5.6)
  }
  point(player, camera, target, meters, alwaysShow) {
    const p = vec(target.x, target.y + 10, target.z)
    p.project(camera)
    const behind = p.z > 1 || p.z < -1
    const out = behind || Math.abs(p.x) > 0.88 || p.y > 0.71 || p.y < -0.76
    if ((!out && !alwaysShow) || meters < 14 || this.state.age < 2.8 || this.state.t < this.areaUntil) {
      this.tracker.style.opacity = 0
      return
    }
    let x = p.x,
      y = p.y
    if (behind) {
      x = p.x > 0 ? -1 : 1
      y = 0
    }
    const border = touch() ? 0.8 : 0.89
    x = clamp(x, -border, border)
    y = clamp(y, -0.51, 0.545)
    if (!out) y = clamp(y + 0.134, -0.51, 0.62)
    if (Math.abs(x) < 0.29) y = Math.max(y, 0.314)
    this.tracker.style.left = (0.5 + 0.5 * x) * 100 + '%'
    this.tracker.style.top = (0.5 - 0.5 * y) * 100 + '%'
    this.tracker.style.opacity = out ? 1 : 0.91
    this.tracker.querySelector('svg').style.transform =
      'rotate(' +
      (Math.abs(x) >= border - 0.001 ? (x > 0 ? -90 : 90) : out && y > 0.51 ? 180 : 0) +
      'deg)'
    const str = Math.round(meters) + ' m'
    if (this.distance.textContent !== str) this.distance.textContent = str
  }
  update(player, camera, goal) {
    this.syncAudio()
    if (this.menuOpen) {
      if (performance.now() > this.confirmUntil && this.confirmUntil) {
        this.confirmUntil = 0
        get('#restart').textContent = '重新开始'
      }
      return
    }
    const { mode, stage, t, age, intro, clock } = this.state
    if (mode === 'ride') {
      const s = this.state.finale
      this.caption.classList.toggle('show', (s > 2 && s < 6.4) || (s > 8.25 && s < 13.2))
      this.caption.textContent = s < 7 ? '风替沙海记住了你的歌。' : '天亮时，鲸群又有了归途。'
      return
    }
    if (mode !== 'play' && mode !== 'free') return
    let hint = t < this.messageUntil ? this.message : ''
    const target = towers[stage]
    if (target) {
      const d = dist(player.pos, target)
      this.point(
        player,
        camera,
        target,
        d,
        t - player.lastSong < 3.7 || (d > 150 && clock > 12 && t % 9 < 4),
      )
      if (d <= 13.4) hint = touch() ? '轻点星芒，唤醒风塔' : '按 E 鸣唱，唤醒风塔'
      else if (!hint && age > 19 && stage === 0 && t - player.lastSong > 18 && clock % 25 < 6)
        hint = touch() ? '轻点星芒，让歌声指路' : '按 E 让歌声指路　·　R 朝向风塔'
    } else if (goal && mode === 'free' && t - player.lastSong < 6) {
      this.point(player, camera, { x: goal.x, y: goal.y - 7, z: goal.z }, dist(player.pos, goal), true)
    } else this.tracker.style.opacity = 0
    const p = player.pos
    if (Math.abs(p.x) > 286 || p.z > 96 || p.z < -738) hint = '风沙渐紧，回到沙海深处吧'
    if (t >= this.areaUntil) this.chapter.classList.remove('show')
    if (this.hint.textContent !== hint) this.hint.textContent = hint
    this.hint.classList.toggle('show', !!hint)
    this.teach.classList.toggle(
      'show',
      mode === 'play' &&
        !hint &&
        intro < 0.6 &&
        stage === 0 &&
        (clock < 9.7 || (clock < 19 && player.walked === 0)),
    )
  }
}
