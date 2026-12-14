import { clamp, smooth, sin, rng } from './math.js'
import { prelude } from './prelude.js'
import { seaMusic } from './sea-music.js'
const pitch = (m) => 440 * 2 ** ((m - 69) / 12)
const quiet = 0.0001
const random = rng(275)
const instruments = ['horizon', 'tide', 'flight', 'sunrise']
// On Safari, declare intentional music playback when the player requests audio,
// and give up the playback session when they pause or mute.
function playback(on) {
  try {
    if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto'
  } catch {}
}
async function download(url) {
  // Some mobile proxies serialize the bodies of simultaneous audio requests.
  // The browser owns connection timeouts. Waiting in that queue is harmless
  // because we can perform the score locally until each layer arrives.
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { priority: 'low' })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const bytes = await response.arrayBuffer()
      if (!bytes.byteLength) throw new Error('Empty audio response')
      return bytes
    } catch (err) {
      if (attempt >= 2 || !navigator.onLine) throw err
      await new Promise((resolve) => setTimeout(resolve, 2400 * (attempt + 1)))
    }
  }
}
function connect(...nodes) {
  for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i])
  return nodes[0]
}
function volume(ctx, n) {
  const g = ctx.createGain()
  g.gain.value = n
  return g
}
function change(node, v, t, tau = 0.08) {
  node.gain.setTargetAtTime(v, t, tau)
}
export class Sound {
  constructor() {
    this.sea = -1
    this.enabled = true
    this.music = 0.76
    this.effects = 0.79
    this.ctx = null
    this.tracks = []
    this.melody = 0
    this.coda = null
    this.whaleTime = 5.9
    this.drift = 0
    this.bellWait = 0
    this.songNote = 0
    this.suspended = false
    const score = document.getElementById('score')
    this.files = score.hasAttribute('data-files') ? JSON.parse(score.textContent) : null
    if (this.files) {
      addEventListener('online', () => {
        this.loading = null
      })
    }
  }
  unlock() {
    if (!this.ctx || this.ctx.state === 'running' || !this.enabled || this.suspended) return
    playback(true)
    this.ctx.resume().catch(() => {})
  }
  start() {
    if (!this.enabled) return
    if (this.ctx) {
      this.unlock()
      return
    }
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return
    playback(true)
    let c
    try {
      c = new Audio({ latencyHint: 'interactive', sampleRate: 32000 })
    } catch {
      try {
        c = new Audio()
      } catch {
        playback(false)
        return
      }
    }
    this.ctx = c
    c.resume().catch(() => {})
    const master = (this.master = volume(c, 0))
    const comp = c.createDynamicsCompressor()
    comp.threshold.value = -13
    comp.knee.value = 12
    comp.ratio.value = 3
    comp.attack.value = 0.008
    comp.release.value = 0.34
    connect(master, comp, c.destination)
    this.fx = volume(c, this.effects)
    this.fx.connect(master)
    this.score = volume(c, this.music)
    this.score.connect(master)
    if (this.files) {
      this.startedAt = c.currentTime + 0.084
      this.prelude = prelude(c, this.score, this.startedAt)
    }
    // Short reflections, with a longer, stereo diffuse tail.
    const hall = (this.hall = c.createConvolver())
    const total = Math.floor(c.sampleRate * 3.7)
    const impulse = c.createBuffer(2, total, c.sampleRate)
    for (let k = 0; k < 2; k++) {
      const signal = impulse.getChannelData(k)
      let mem = 0
      for (let j = 0; j < total; j++) {
        mem = 0.63 * mem + 0.37 * random(-1, 1)
        signal[j] = mem * Math.pow(1 - j / total, 4.9) * smooth(0.014, 0.062, j / c.sampleRate)
      }
    }
    hall.buffer = impulse
    connect(hall, volume(c, 0.63), this.fx)
    const noise = (this.noise = c.createBuffer(1, c.sampleRate * 6, c.sampleRate))
    const signal = noise.getChannelData(0)
    for (let i = 0; i < signal.length; i++) signal[i] = random(-1, 1)
    this.beds = []
    for (const [freq, q, pan, rate] of [
      [176, 0.52, -0.54, 0.77],
      [380, 0.66, 0.52, 1],
      [1380, 0.75, 0.1, 0.97],
      [3650, 0.55, -0.17, 1.13],
    ]) {
      const src = c.createBufferSource()
      src.buffer = noise
      src.loop = true
      src.playbackRate.value = rate
      const band = c.createBiquadFilter()
      band.type = 'bandpass'
      band.Q.value = q
      band.frequency.value = freq
      const gain = volume(c, 0),
        stereo = c.createStereoPanner()
      stereo.pan.value = pan
      connect(src, band, gain, stereo, this.fx)
      src.start(c.currentTime, random(0.1, 4))
      this.beds.push({ band, gain, stereo })
    }
    change(master, 0.84, c.currentTime, 0.4)
    if (this.sea >= 0) this.region(this.sea)
    if (!this.files) this.loading = this.load()
  }
  region(i) {
    this.sea = i
    if (!this.ctx) return
    if (i >= 0) this.band ??= seaMusic(this.ctx, this.score, this.hall.buffer)
    this.band?.play(i)
  }
  answer(i, index) {
    if (!this.ctx || !this.enabled) return
    const root = [
      [62, 66, 69, 73, 74],
      [57, 61, 64, 69, 71, 73, 76, 81],
      [62, 69, 74, 78, 81, 86, 90],
    ][i][index]
    this.chime(root, 0.146, -0.17)
    this.chime(root + 7, 0.087, 0.23, 0.159)
    this.chime(root + 12, 0.064, -0.19, 0.31)
    this.rush(i === 1 ? 162 : 970, i === 1 ? 2440 : 331, 1.4, 0.15, 0.26, 0, 0.3, 0.7)
    if (i === 0) this.call(1, -0.27, 0.057, 0.43)
  }
  victory(i) {
    if (!this.ctx || !this.enabled) return
    this.band?.cadenza()
    this.call(0, -0.23, 0.127, 0.56)
    if (i === 2) this.call(1, 0.29, 0.12, 4.82)
    this.whaleTime = i === 2 ? 9 : 12
  }
  async load() {
    const c = this.ctx
    const data = this.files || JSON.parse(document.getElementById('score').textContent)
    if (!data.horizon) return
    this.decoding ??= new Set()
    await Promise.all(
      instruments.map(async (k, i) => {
        if (!data[k] || this.decoding.has(k) || this.tracks[i] || (k === 'sunrise' && this.codaBuffer))
          return
        this.decoding.add(k)
        try {
          let bytes
          if (this.files) {
            bytes = await download(data[k])
          } else {
            const bin = atob(data[k]),
              u8 = new Uint8Array(bin.length)
            for (let j = 0; j < bin.length; j++) u8[j] = bin.charCodeAt(j)
            bytes = u8.buffer
          }
          const buf = await c.decodeAudioData(bytes)
          if (k === 'sunrise') {
            this.codaBuffer = buf
            if (this.codaRequested != null) this.sunrise(this.codaRequested)
            return
          }
          const src = c.createBufferSource(),
            gain = volume(c, 0)
          src.buffer = buf
          src.loop = true
          src.loopEnd = buf.duration
          connect(src, gain, this.score)
          // If a layer arrives late, join the other layers on the same beat.
          this.startedAt ??= c.currentTime + 0.084
          const when = Math.max(this.startedAt, c.currentTime + 0.01)
          src.start(when, (when - this.startedAt) % buf.duration)
          this.tracks[i] = { src, gain }
        } catch (err) {
          console.warn('无法载入配乐声部', k, err)
        } finally {
          this.decoding.delete(k)
        }
      }),
    )
  }
  sunrise(at = this.ctx?.currentTime) {
    if (!this.ctx || !this.enabled) return
    this.clearEnding()
    if (!this.codaBuffer) {
      this.codaRequested = at
      return
    }
    const t = this.ctx.currentTime
    if (t - at >= this.codaBuffer.duration) return
    const source = this.ctx.createBufferSource(),
      level = volume(this.ctx, 0)
    source.buffer = this.codaBuffer
    connect(source, level, this.score)
    source.start(t, t - at)
    change(level, 0.98, t, 0.73)
    this.coda = { source, level, time: at }
    this.whaleTime = 6.36
  }
  clearEnding() {
    this.codaRequested = null
    if (!this.coda) return
    const t = this.ctx.currentTime
    change(this.coda.level, 0, t, 0.31)
    try {
      this.coda.source.stop(t + 1.64)
    } catch {}
    this.coda = null
  }
  set(music, effects, enabled) {
    this.music = music
    this.effects = effects
    this.enabled = enabled
    if (!this.ctx) return
    if (!enabled) playback(false)
    const t = this.ctx.currentTime
    change(this.fx, effects, t)
    change(this.score, music * (this.storyVolume ?? 1), t)
    change(this.master, enabled ? 0.84 : 0, t)
  }
  pause(on) {
    this.suspended = on
    if (!this.ctx) return
    playback(!on && this.enabled)
    if (on) this.ctx.suspend().catch(() => {})
    else if (this.enabled) this.ctx.resume().catch(() => {})
  }
  path(pan, send) {
    const c = this.ctx,
      p = c.createStereoPanner()
    p.pan.value = clamp(pan, -1, 1)
    p.connect(this.fx)
    if (send > 0) connect(p, volume(c, send), this.hall)
    return p
  }
  // Amplitude envelopes always start and end near silence. Oscillators
  // release themselves and their effect sends once playback ends.
  tone(freq, len, vol, offset = 0, pan = 0, wet = 0.6, curve = 1, attack = 0.016) {
    if (!this.ctx || !this.enabled || this.suspended) return
    const c = this.ctx,
      t = c.currentTime + offset
    const stop = t + len
    const out = this.path(pan, wet)
    const osc = c.createOscillator(),
      amp = volume(c, quiet)
    osc.frequency.setValueAtTime(freq, t)
    osc.frequency.exponentialRampToValueAtTime(freq * curve, stop)
    amp.gain.setValueAtTime(quiet, t)
    amp.gain.linearRampToValueAtTime(vol, t + attack)
    amp.gain.exponentialRampToValueAtTime(Math.max(quiet, vol * 0.14), t + attack + (len - attack) * 0.49)
    amp.gain.exponentialRampToValueAtTime(quiet, stop)
    connect(osc, amp, out)
    osc.start(t)
    osc.stop(stop + 0.02)
  }
  rush(start, end, len, amp, pan = 0, delay = 0, attack = 0.016, wet = 0.15) {
    if (!this.ctx || !this.enabled || this.suspended) return
    const c = this.ctx,
      t = c.currentTime + delay
    const src = c.createBufferSource(),
      filter = c.createBiquadFilter()
    src.buffer = this.noise
    filter.type = 'bandpass'
    filter.Q.value = 0.74
    filter.frequency.setValueAtTime(start, t)
    filter.frequency.exponentialRampToValueAtTime(end, t + len)
    const a = volume(c, quiet)
    a.gain.setValueAtTime(quiet, t)
    a.gain.linearRampToValueAtTime(amp, t + attack)
    a.gain.exponentialRampToValueAtTime(quiet, t + len)
    connect(src, filter, a, this.path(pan, wet))
    src.start(t, random(0, 2.1))
    src.stop(t + len + 0.04)
  }
  chime(note, v = 0.12, pan = 0, offset = 0) {
    const f = pitch(note)
    this.tone(f, 2.42, v, offset, pan, 1.18, 1.0005, 0.026)
    this.tone(f * 2.003, 1.49, v * 0.41, offset, pan, 0.8, 0.9994, 0.009)
    this.tone(f * 3.007, 0.82, v * 0.15, offset, pan, 0.92, 0.998, 0.006)
    this.tone(f * 4.765, 0.39, v * 0.064, offset, pan, 0.87, 1, 0.007)
  }
  call(variant = 0, pan = -0.31, level = 0.1, delay = 0) {
    // A breath, an arching pitch bend and moving formants for the sky whales.
    if (!this.ctx || !this.enabled || this.suspended) return
    const c = this.ctx,
      t = c.currentTime + 0.02 + delay,
      d = variant ? 3.3 : 5.7
    const f = pitch(variant ? 57 : 45)
    const out = this.path(pan, 1.88)
    for (let j = 0; j < 5; j++) {
      const osc = c.createOscillator()
      const amp = volume(c, quiet)
      const strength = level * [0.96, 0.38, 0.175, 0.069, 0.036][j]
      const steps = variant
        ? [0.68, 0.84, 1.007, 1.02, 0.86, 0.76, 0.69]
        : [0.73, 0.99, 1.034, 0.976, 0.883, 0.704, 0.63]
      steps.forEach((k, i) => {
        const at = t + (i * d) / (steps.length - 1)
        osc.frequency.exponentialRampToValueAtTime(f * k * (j + 1) * (1 + j * 0.00137), at)
      })
      const vibr = c.createOscillator(),
        depth = volume(c, 1.2 + j * 0.69)
      vibr.frequency.value = 3.18 + j * 0.042
      connect(vibr, depth, osc.detune)
      amp.gain.setValueAtTime(quiet, t)
      amp.gain.linearRampToValueAtTime(strength, t + d * 0.307)
      amp.gain.linearRampToValueAtTime(strength * 0.59, t + d * 0.594)
      amp.gain.exponentialRampToValueAtTime(quiet, t + d)
      connect(osc, amp, out)
      vibr.start(t)
      osc.start(t)
      vibr.stop(t + d)
      osc.stop(t + d + 0.02)
    }
  }
  effect(name, p, index = 0) {
    if (!this.ctx || !this.enabled || this.suspended) return
    const pan = p.left ? -0.22 : 0.22
    switch (name) {
      case 'step':
        if (this.sea >= 0) {
          this.rush(this.sea === 0 ? 1330 : 899, 358, 0.31, 0.097, pan)
          this.rush(3251, 1490, 0.253, 0.037, pan, 0.046, 0.053)
          if (this.sea === 0) this.tone(random(461, 815), 0.137, 0.02, 0.059, pan, 0.62, 1.53, 0.012)
          if (this.sea === 2) this.tone(random(1550, 2780), 0.26, 0.011, 0.048, pan, 0.8, 0.83)
          break
        }
        this.rush(random(600, 1380), 198, 0.215, 0.137, pan)
        this.rush(random(2700, 4760), 1370, 0.259, 0.031, pan, 0.018, 0.045)
        this.tone(random(104, 147), 0.12, 0.042, 0, pan, 0.02, 0.48)
        break
      case 'land':
        this.rush(368, 99, 0.69, 0.39, 0)
        this.rush(2440, 463, 0.727, 0.111, 0, 0.022, 0.049)
        this.tone(104, 0.37, 0.114, 0, 0, 0.1, 0.44)
        break
      case 'jump':
        this.rush(314, 1880, 0.78, 0.146, pan, 0, 0.127)
        this.tone(294, 0.44, 0.045, 0.048, pan, 0.69, 1.5, 0.113)
        break
      case 'glide':
        this.rush(3476, 246, 0.96, 0.129, -0.27, 0.006, 0.08, 0.58)
        this.rush(2640, 251, 0.86, 0.128, 0.31, 0.043, 0.12, 0.6)
        this.chime(81, 0.035, 0.27, 0.18)
        break
      case 'soar':
        this.rush(183, 1948, 2.14, 0.21, 0.26, 0.021, 0.25, 0.42)
        for (const [i, key] of [69, 76, 78, 83].entries())
          this.chime(key, 0.074 - i * 0.01, 0.2 * i - 0.29, 0.16 * i)
        break
      case 'wing':
        this.rush(1292, 218, 0.72, 0.135, pan, 0, 0.124, 0.23)
        this.rush(3873, 721, 0.69, 0.043, -pan, 0.06, 0.15, 0.24)
        break
      case 'sing': {
        const m = [69, 74, 76, 78, 74, 71][this.songNote++ % 6]
        this.chime(m, 0.16, 0)
        this.chime(m + 12, 0.051, 0.38, 0.18)
        this.tone(pitch(m - 12), 2.17, 0.18, 0, -0.12, 1.06, 0.996, 0.185)
        this.tone(pitch(m - 24), 2.04, 0.107, 0.038, 0.16, 0.96, 1.001, 0.21)
        this.rush(360, 1777, 0.96, 0.067, 0, 0, 0.11, 0.69)
        this.drift = 1.4
        break
      }
      case 'pickup':
        this.chime([74, 78, 81, 83, 86, 88][index % 6], 0.094, pan)
        this.chime([81, 86, 88, 90][index % 4], 0.042, -pan, 0.166)
        break
      case 'launch':
        this.rush(112, 1375, 1.92, 0.32, 0, 0, 0.21, 0.74)
        for (let i = 0; i < 4; i++) this.chime([57, 64, 69, 76][i], 0.088, 0.29 * i - 0.42, 0.12 * i)
        break
      case 'start':
        this.chime(69, 0.11, -0.21, 0.05)
        this.chime(76, 0.072, 0.34, 0.41)
        this.chime(78, 0.06, 0.14, 0.92)
        break
      case 'tower':
      case 'end':
        this.tone(73.42, 5.5, 0.22, 0.21, 0, 1.28, 1, 0.42)
        this.tone(110, 4.8, 0.14, 0.31, 0, 1.36, 1, 0.41)
        this.rush(121, 2754, 3.15, 0.199, 0, 0, 0.86, 0.84)
        for (const [i, n] of [50, 57, 62, 66, 69, 74, 81, 86].entries())
          this.chime(n, 0.165 - 0.011 * i, sin(i * 3.7) * 0.62, 0.39 + i * 0.207)
        this.call(index === 1, 0, 0.13)
        this.whaleTime = 16
        break
    }
  }
  update(dt, t, hero, day, near, windPan, playing) {
    const c = this.ctx
    if (!c || this.suspended || !this.enabled || c.state !== 'running') return
    // On Pages the local arrangement plays immediately. Only request the
    // recorded parts once the player enters a chapter that uses them.
    if (
      this.files &&
      !this.loading &&
      playing &&
      this.sea < 0 &&
      this.music > 0 &&
      location.protocol !== 'file:' &&
      navigator.onLine !== false
    ) {
      this.loading = this.load()
    }
    const now = c.currentTime
    if (hero.glide > 0.32 && !this.open) this.effect('glide', hero)
    this.open = hero.glide > 0.32
    this.whaleTime -= dt
    this.bellWait -= dt
    this.drift = Math.max(0, this.drift - dt)
    if (this.whaleTime <= 0) {
      this.call(this.melody++ % 2, random(-0.61, 0.61), random(0.061, 0.093))
      this.whaleTime = random(21, 37)
    }
    if (near > 0 && this.bellWait <= 0) {
      this.chime([74, 81, 86, 78][((t * 4) | 0) % 4], 0.055 * near, windPan)
      this.bellWait = random(2.85, 4.8)
    }
    const run = clamp(hero.speed / 15),
      soar = hero.glide,
      gust = 0.73 + 0.19 * sin(t * 0.63) + 0.12 * sin(t * 1.3)
    const v = [
      0.081 + 0.141 * run + 0.142 * soar,
      0.047 + 0.053 * run + 0.072 * soar,
      0.012 + 0.043 * run + 0.073 * hero.slide,
      0.004 + 0.017 * run + 0.029 * hero.slide,
    ]
    const freqs = [
      142 + 66 * gust + 153 * run,
      381 + 162 * gust + 314 * run,
      1268 + 445 * gust + 884 * run,
      3415 + 721 * gust,
    ]
    this.beds.forEach(({ gain, band }, i) => {
      change(gain, v[i] * gust, now, 0.24)
      band.frequency.setTargetAtTime(freqs[i], now, 0.27)
    })
    const swell = smooth(0.6, 2.95, day) * (1 - smooth(4, 5, day))
    const finalMix = this.coda ? smooth(12.57, 19.7, now - this.coda.time) : 1
    const mixdown = [
      0.74 - 0.092 * soar,
      0.87 - 0.18 * soar - 0.1 * swell,
      0.014 + 0.34 * swell + soar * 0.61 + run * 0.153,
    ].map((v) =>
      this.sea >= 0 ? 0 : v * finalMix * (playing ? 1 : 0.68) * (1 - 0.34 * clamp(this.drift)),
    )
    if (this.sea >= 0) this.band?.update(now, soar, run, this.drift)
    this.prelude?.(now, this.tracks, mixdown)
    for (let i = 0; i < this.tracks.length; i++) {
      if (!this.tracks[i]) continue
      change(this.tracks[i].gain, mixdown[i], now, i === 2 ? 0.64 : 0.84)
    }
  }
}
