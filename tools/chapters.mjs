// Test resuming a pre-expansion save, progression boundaries, and audible
// music in all new areas with the original MP3s intentionally unavailable.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { bundle } from './build.mjs'
import { bookFrom, Voyage } from '../src/tide-map.js'

const early = {
  stage: 3,
  collection: Array.from({ length: 12 }, (_, i) => i),
  x: 69,
  z: -512,
  yaw: 2.61,
  day: 4,
  clock: 95,
  travel: 710,
}
const data = await bundle(true, true, true)
const address = 'https://play.test/whalesong/'
const key = 'whalesong.v1.checkpoint'
const fake = { x: 0, z: 0, yaw: 0, clock: 10, travel: 60 }
assert.equal(bookFrom({ slots: [{ ...fake, marks: [2] }] }).slots[0], null)
assert.equal(bookFrom({ slots: [{ ...fake, marks: [0, 0] }] }).slots[0], null)
assert.equal(bookFrom({ slots: [{ ...fake, marks: [0], x: NaN }] }).slots[0], null)
const ring = new Voyage(1)
ring.choose(fake)
assert.equal(ring.contact({ pos: { ...ring.target, y: 0 }, grounded: true }, true), -1)
assert.equal(ring.contact({ pos: { ...ring.target, x: 10 }, grounded: false }, false), -1)
assert.equal(ring.contact({ pos: ring.target, grounded: false }, false), 0)
const v = new Voyage(2)
v.choose(fake)
v.mark(3, fake, 10)
assert.equal(v.marks.has(3), true)

for (const api of [chromium, webkit]) {
  const browser = await api.launch(
    api === webkit ? {} : { channel: process.env.CHROME_CHANNEL || 'chrome' },
  )
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error' || m.text().includes('INVALID_OPERATION'))
        errors.push(m.text().slice(0, 300))
    })
    await p.route('**/*', (r) =>
      r.request().url() === address
        ? r.fulfill({ body: data, contentType: 'text/html;charset=utf-8' })
        : r.abort(),
    )
    await p.addInitScript(
      ({ early, key }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(early))
      },
      { early, key },
    )
    const ready = () => p.waitForSelector('#loading.ready', { state: 'attached' })
    const tap = (sel) => p.locator(sel).tap()
    const legacy = async () =>
      assert.deepEqual(await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key), early)
    await p.goto(address)
    await ready()
    assert.equal(await p.locator('#start-label').textContent(), '继续探索')
    await tap('#tide-entry')
    await p.waitForFunction(() => game.state.tide?.level === 0 && game.sound.ctx?.state === 'running')
    const music = async (i) => {
      await p.evaluate(() => {
        if (window.rms) return
        const sound = game.sound
        if (sound.tracks.length !== 0) throw Error('Expected no prerecorded stems')
        const meter = sound.ctx.createAnalyser()
        sound.score.connect(meter)
        const samples = new Float32Array(meter.fftSize)
        window.rms = () => {
          meter.getFloatTimeDomainData(samples)
          return Math.sqrt(samples.reduce((a, v) => a + v * v, 0) / samples.length)
        }
      })
      await p.waitForFunction((i) => game.sound.sea === i && window.rms() > 0.004, i, { timeout: 5000 })
      const colors = await p.evaluate(() =>
        Object.entries(game.u)
          .filter(([k]) => k.startsWith('c'))
          .map(([, v]) => v.value.toArray())
          .flat(),
      )
      assert.ok(colors.length >= 54 && colors.every(Number.isFinite))
    }
    await music(0)
    await tap('#pause')
    await tap('#open-map')
    assert.ok(await p.locator('#level-5').isDisabled())
    assert.ok(await p.locator('#level-6').isDisabled())
    await tap('#close-map')
    await tap('#resume')
    await legacy()
    const hit = async (order) =>
      p.evaluate((order) => {
        const g = window.game
        for (const n of order) {
          const v = g.state.tide,
            pt = v.points[n]
          g.pos.copy(pt)
          g.player.velocity.set(0, 0, 0)
          g.player.grounded = v.level !== 1
          g.player.lastSong = -10
          if (v.level === 0 || v.altar) g.action('sing')
          g.update(0.016)
          if (!v.marks.has(n)) throw Error('Missed ' + n)
        }
        return g.state.mode
      }, order)
    assert.equal(await hit([0, 1]), 'play')
    await p.reload()
    await ready()
    await tap('#start')
    await p.waitForFunction(() => game.state.tide?.marks.size === 2)
    await legacy()
    assert.equal(await hit([2, 3, 4]), 'ride')
    // Reload while the IV cinematic is still playing.
    await p.reload()
    await ready()
    await tap('#start')
    await p.waitForFunction(() => game.state.tide?.level === 1)
    await music(1)
    // Recover when re-entering from the cloud floor only 10 m from a high ring.
    const recovered = await p.evaluate(() => {
      const g = game
      g.pos.set(0, 0, -52)
      g.input.keys.add('KeyW')
      g.input.keys.add('Space')
      for (let n = 0; n < 42 * 6 && !g.state.tide.marks.size; n++) g.update(1 / 42)
      g.input.clear()
      return g.state.tide.marks.has(0)
    })
    assert.equal(recovered, true)
    assert.equal(await hit([1, 2, 3, 4, 5, 6, 7]), 'ride')
    await tap('#skip')
    await tap('#next')
    await music(2)
    assert.equal(await hit([3, 5, 4, 0, 1, 2]), 'play')
    await p.waitForFunction(() => game.state.tide.altar)
    assert.equal(await hit([6]), 'ride')
    await tap('#skip')
    await tap('#next')
    await p.waitForFunction(() => game.state.mode === 'free')
    await tap('#pause')
    await tap('#restart')
    assert.equal(await p.evaluate(() => game.state.mode), 'free')
    await tap('#restart')
    await p.waitForFunction(() => game.state.tide.marks.size === 0)
    await legacy()
    await tap('#pause')
    await tap('#open-map')
    await tap('#level-3')
    await p.waitForFunction(() => game.state.mode === 'free' && game.state.tide === null)
    assert.deepEqual(
      await p.evaluate(() => [game.state.stage, game.state.collection.size, game.player.canSoar]),
      [3, 12, true],
    )
    assert.deepEqual(errors, [])
    console.log(api.name(), '旧存档、新篇分关存档、背景配乐、风环判定、乱序收集、结局及重玩通过')
  } finally {
    await browser.close()
  }
}
