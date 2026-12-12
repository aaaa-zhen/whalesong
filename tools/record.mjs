// Deterministic real-time playthrough. Audio uses the very same Web Audio
// graph as the game, scheduled at video time instead of wall time.
import { chromium } from 'playwright'
import { writeFile, appendFile, mkdir } from 'node:fs/promises'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { bundle } from './build.mjs'
import { tideReel } from './reel.mjs'

const reel = process.argv.includes('--tides')
const fps = Number(process.env.FPS || (reel ? 30 : 60)),
  w = Number(process.env.WIDTH || 1920),
  h = (w * 9) / 16
const intro = 3.6,
  probe = !!process.env.PROBE
await mkdir('qa', { recursive: true })
await mkdir('extras', { recursive: true })
const name = reel ? 'tides' : 'capture'
const out = 'qa/' + name + '.mp4',
  audio = 'qa/' + name + '.f32'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
let ff
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  page.on('pageerror', (e) => {
    throw e
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 510))
  })
  await page.evaluate(() => {
    const raw = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => (fn.name === 'tick' ? 0 : raw(fn))
    window.now = 0
    const context = (window.mix = new OfflineAudioContext(2, 32000 * 94, 32000))
    const clocked = new Proxy(context, {
      get(source, key) {
        if (key === 'currentTime') return window.now
        if (key === 'state') return 'running'
        if (key === 'resume' || key === 'suspend') return async () => {}
        const v = Reflect.get(source, key, source)
        return typeof v === 'function' ? v.bind(source) : v
      },
    })
    window.AudioContext = class {
      constructor() {
        return clocked
      }
    }
  })
  await page.setContent(await bundle(true, reel))
  await page.addStyleTag({
    content:
      '#loading, .note, .invitation, #tools, #hud, #ending, #cinema {display:none!important} #landing{transition:none!important}',
  })
  const seconds = 29
  if (reel) await page.evaluate(tideReel, { fps, seconds })
  else
    await page.evaluate(
      async ({ fps, intro }) => {
        const g = window.game
        g.sound.start()
        await g.sound.loading
        g.sound.whaleTime = 17.75
        if (g.sound.tracks.length !== 3) throw new Error('Missing stems')
        let endTime
        const fade = document.createElement('canvas')
        const ctx = fade.getContext('2d', { alpha: false })
        window.frameAt = (f, draw) => {
          const t = f / fps,
            dt = 1 / fps
          window.now = t
          if (f === Math.round(intro * fps)) g.action('enter')
          if (t < intro) {
            document.querySelector('#landing').style.opacity = String(Math.min(1, (intro - t) / 0.82))
          }
          if (f === Math.round((intro + 1.34) * fps)) g.action('sing')
          const stage = g.state.stage
          if (t >= intro + 2.21 && stage < 3) {
            const end = [3, 7, 12][stage]
            let idx = [0, 3, 7][stage]
            while (idx < end && g.state.collection.has(idx)) idx++
            const dest = idx === end ? g.towers[stage] : g.route.list[idx].pt
            const dx = dest.x - g.pos.x,
              dz = dest.z - g.pos.z,
              d = Math.hypot(dx, dz)
            const angle = Math.atan2(-dx, -dz) - g.follow.yaw
            const speed = d < 2.75 ? 0.55 : 1
            g.input.joyX = -speed * Math.sin(angle)
            g.input.joyY = speed * Math.cos(angle)
            if (idx === end && d < 10.43) g.action('sing')
          }
          g.update(dt)
          if (draw) g.draw()
          let canvas = g.renderer.domElement
          if (draw && g.state.mode === 'after') {
            if (endTime === undefined) {
              endTime = t
              fade.width = canvas.width
              fade.height = canvas.height
            }
            ctx.drawImage(canvas, 0, 0)
            const u = Math.min(1, (t - endTime) / 2.6)
            ctx.fillStyle = 'rgba(0,0,0,' + u * u * (3 - 2 * u) + ')'
            ctx.fillRect(0, 0, fade.width, fade.height)
            canvas = fade
          }
          return {
            stats: [
              g.state.mode,
              g.state.stage,
              g.state.collection.size,
              g.pos.x.toFixed(1),
              g.pos.z.toFixed(1),
            ],
            frame: draw && t >= intro ? canvas.toDataURL('image/jpeg', 0.96).split(',')[1] : null,
          }
        }
      },
      { fps, intro },
    )
  if (!probe) {
    ff = spawn(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        String(fps),
        '-c:v',
        'mjpeg',
        '-i',
        '-',
        '-vf',
        'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '20.5',
        '-maxrate',
        '9600k',
        '-bufsize',
        '16000k',
        '-threads',
        '8',
        '-colorspace',
        'bt709',
        '-color_trc',
        'bt709',
        '-color_primaries',
        'bt709',
        '-an',
        out,
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    )
  }
  let f = 0,
    stop = (reel ? seconds : 92) * fps
  while (f < stop) {
    const snapshot = probe && f % Math.round(fps * 2.5) === 0
    const { stats, frame } = await page.evaluate(
      ([f, draw]) => window.frameAt(f, draw),
      [f, !probe || snapshot],
    )
    if (f % (fps * 5) === 0) console.log(f / fps, ...stats)
    if (stats[0] === 'after' && stop === 92 * fps) stop = f + Math.round(2.77 * fps)
    if (snapshot) await page.screenshot({ path: 'qa/demo-' + f + '.jpg', type: 'jpeg', quality: 91 })
    if (reel && frame && [8, 11.6, 23.4].some((s) => f === Math.round(s * fps))) {
      await writeFile('qa/tides-' + stats[0] + '.jpg', Buffer.from(frame, 'base64'))
    }
    if (!probe) {
      const bin = frame
        ? Buffer.from(frame, 'base64')
        : await page.screenshot({ type: 'jpeg', quality: 96 })
      if (!ff.stdin.write(bin)) await once(ff.stdin, 'drain')
    }
    f++
  }
  if (stop === 92 * fps) throw new Error('Playthrough did not end in time')
  if (ff) {
    const closed = once(ff, 'close')
    ff.stdin.end()
    const [code] = await closed
    if (code) throw new Error('Video encode failed')
  }
  console.log('Mixing', stop / fps, 'seconds')
  await page.evaluate(async () => {
    window.buffer = await window.mix.startRendering()
  })
  await writeFile(audio, '')
  const total = Math.ceil((stop / fps) * 32000)
  for (let i = 0; i < total; i += 48000) {
    const chunk = await page.evaluate(
      ([i, n]) => {
        const a = buffer.getChannelData(0),
          b = buffer.getChannelData(1)
        const out = new Float32Array(n * 2)
        for (let j = 0; j < n; j++) {
          out[j * 2] = a[i + j]
          out[j * 2 + 1] = b[i + j]
        }
        const u = new Uint8Array(out.buffer)
        let result = ''
        for (let j = 0; j < u.length; j += 4096) result += String.fromCharCode(...u.subarray(j, j + 4096))
        return btoa(result)
      },
      [i, Math.min(48000, total - i)],
    )
    await appendFile(audio, Buffer.from(chunk, 'base64'))
  }
  const duration = stop / fps
  const audioIn = ['-f', 'f32le', '-ar', '32000', '-ac', '2', '-i', audio]
  const audioFX = ['-af', 'volume=1.04,afade=t=in:d=1,afade=t=out:st=' + (duration - 2.8) + ':d=2.7']
  if (!probe) {
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-i',
      out,
      ...audioIn,
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-c:v',
      'copy',
      ...audioFX,
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      '-metadata',
      reel ? 'title=沙海鲸歌 · 潮汐彼岸' : 'title=沙海鲸歌 · 实机演示',
      reel ? 'extras/沙海鲸歌 - 潮汐彼岸.mp4' : 'extras/沙海鲸歌 - 实机演示.mp4',
    ])
  } else {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...audioIn, ...audioFX, 'qa/capture.wav'])
  }
} finally {
  if (ff && !ff.stdin.writableEnded) ff.stdin.end()
  await browser.close()
}
