// Drive real input events in the test build. Only the clock runs faster.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'
import { quietAudio } from './test-audio.mjs'

const wk = process.argv.includes('wk')
const browser = await (wk ? webkit.launch() : chromium.launch({ channel: process.env.CHROME_CHANNEL }))
const errors = []
const html = await readFile('qa/test.html')
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
})
await page.addInitScript(quietAudio)
page.on('pageerror', (e) => errors.push(e.stack))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 512))
})
await page.route('**/*', (r) => r.fulfill({ body: html, contentType: 'text/html;charset=utf-8' }))
const step = (count) =>
  page.evaluate((k) => {
    const g = window.story
    g.step(k)
    const { n, p, pos, goal, transition } = g.read
    return {
      n,
      p,
      y: pos.y,
      z: pos.z,
      hold: g.input.hold,
      forward: g.input.y,
      flying: g.player.sailing,
      grounded: g.player.grounded,
      distance: goal ? Math.hypot(pos.x - goal.x, pos.z - goal.z) : null,
      advancing: !!transition,
    }
  }, count)
const wing = page.locator('#pad .jump')
const center = async (el, id) => {
  const r = await el.boundingBox()
  assert.ok(r && r.width >= 40 && r.height >= 40)
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, id }
}
const key = page.keyboard
const resume = async (name) => {
  await page.reload()
  await page.waitForSelector('#loading.ready', { state: 'attached' })
  assert.equal(await page.locator('#start-label').textContent(), '继续 · ' + name)
  await page.locator('#start').tap()
}
try {
  await page.goto('https://game.test/')
  await page.waitForSelector('#loading.ready', { state: 'attached' })
  await page.locator('#start').tap()
  const spawn = await step(115)
  assert.equal(spawn.n, 1)
  await wing.waitFor({ state: 'visible' })
  await wing.tap()
  const tap = await step(9)
  assert.ok(!tap.flying && !tap.grounded && tap.y > spawn.y + 0.8)
  assert.ok((await step(48)).grounded)
  const pad = await center(wing, 2)
  if (!wk) {
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    const start = await center(page.locator('#stick'), 1)
    const up = { ...start, y: start.y - 58 }
    await touch('touchStart', start)
    await touch('touchMove', up)
    await touch('touchStart', up, pad)
    const soaring = await step(45)
    assert.ok(soaring.forward > 0.9 && soaring.hold && soaring.flying && soaring.z < -10)
    await touch('touchCancel')
    const stopped = await step(1)
    assert.ok(!stopped.hold && !stopped.forward)
  } else {
    await page.mouse.move(pad.x, pad.y)
    await page.mouse.down()
    assert.ok((await step(42)).flying)
    await page.mouse.up()
    assert.equal((await step(1)).hold, false)
  }
  assert.ok((await step(180)).grounded)
  assert.equal(await page.locator('.pressed').count(), 0)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.locator('#pause').tap()
  await page.locator('#open-map').tap()
  await page.locator('#map-list button').first().tap()
  for (const chapter of [1, 2, 3]) {
    await key.down('w')
    await key.down('Space')
    const flight = await step(54)
    assert.equal(flight.n, chapter)
    assert.ok(flight.flying && flight.hold && !flight.grounded)
    // Fly straight without recentering. Watch both the guide and the camera
    // during the second bridge crossing and the third chapter's farewell.
    const path = await page.evaluate(() => {
      const g = window.story
      const { n, goal, pos } = g.read
      const w = g.whale,
        last = w.position.clone(),
        rotation = w.quaternion.clone()
      const camera = g.camera,
        yaw = g.follow.yaw,
        tip = last.clone()
      let stride = 0,
        turn = 0,
        radius = Infinity,
        min = Infinity,
        max = -Infinity
      let bridge = Infinity
      for (let i = 0; i < 720 && Math.hypot(pos.x - goal.x, pos.z - goal.z) > 11; i++) {
        g.step()
        if (n === 1) continue
        stride = Math.max(stride, last.distanceTo(w.position))
        turn = Math.max(turn, rotation.angleTo(w.quaternion))
        radius = Math.min(radius, Math.hypot(pos.x - camera.position.x, pos.z - camera.position.z))
        const spine = w.children[0].material.uniforms.spine.value
        const y = tip.set(-4.77, 0.16, 0).applyMatrix4(spine[4]).y
        min = Math.min(min, y)
        max = Math.max(max, y)
        last.copy(w.position)
        rotation.copy(w.quaternion)
        if (n === 2 && pos.z < -246 && pos.z > -258) bridge = Math.min(bridge, pos.y, camera.position.y)
      }
      g.draw()
      const drift = (pos.x - goal.x) * Math.cos(yaw) - (pos.z - goal.z) * Math.sin(yaw)
      return { stride, turn, radius, swing: max - min, bridge, drift }
    })
    if (chapter > 1) {
      assert.ok(path.stride > 0 && path.stride < 1 && path.turn < 0.1, JSON.stringify(path))
      assert.ok(path.swing > 1 && path.radius > 5, JSON.stringify(path))
    }
    if (chapter === 2) assert.ok(Number.isFinite(path.bridge) && path.bridge > 23, JSON.stringify(path))
    assert.ok(Math.abs(path.drift) < 0.5, JSON.stringify(path))
    const current = await step(1)
    assert.ok(current.distance <= 11 && current.flying, JSON.stringify(current))
    await key.up('Space')
    await key.up('w')
    await page.locator('#pad .sing').tap()
    assert.ok((await step(1)).advancing)
    if (chapter === 1) await resume('巨鲸之下')
    else await step(chapter === 3 ? 162 : 102)
  }
  assert.equal((await step(1)).n, 4)
  // The last tower should be behind the camera, and the guide should
  // remain in shot even if we wait for the launch to settle.
  const view = await page.evaluate(() => {
    const g = window.story
    g.start(2)
    g.step(37)
    const cameraZ = g.camera.position.z
    g.step(108)
    const { x, y, z } = g.whale.position.clone().project(g.camera)
    return { cameraZ, x, y, z }
  })
  assert.ok(view.cameraZ < -103 && view.z < 1 && Math.max(Math.abs(view.x), Math.abs(view.y)) < 0.85)
  await key.down('w')
  await key.down('Space')
  const overhead = await page.evaluate(() => {
    const g = window.story
    for (let i = 0; i < 500 && g.player.pos.z > -249; i++) g.step()
    return g.player.pos.toArray()
  })
  assert.ok(overhead[1] > 23 && overhead[2] < -248)
  await page.locator('#pause').tap()
  await key.up('w')
  await key.up('Space')
  await resume('巨鲸之下')
  assert.deepEqual(await page.evaluate(() => window.story.player.pos.toArray()), overhead)
  assert.ok((await step(1)).flying)
  const deck = await step(150)
  assert.ok(deck.grounded && deck.y > 21 && deck.y < 23)
  await key.down('Space')
  assert.ok((await step(60)).y > deck.y + 2)
  await key.up('Space')
  await page.evaluate(() => window.story.start(5, { p: 0, x: 0, z: -62 }))
  await key.down('w')
  await key.down('Space')
  assert.equal((await step(84)).p, 1, 'Take off from the deck directly below a saved ring')
  await key.up('Space')
  await key.up('w')
  await page.evaluate(() => {
    const g = window.story
    g.start(7, { refrain: [74, 69, 76] })
    g.player.pos.copy(g.goal())
    g.action('sing')
  })
  const season = () =>
    page.evaluate(() => {
      const g = window.story
      return [g.read.p, g.state.day, g.sound.sea, g.player.pos.x, g.player.pos.z]
    })
  const summer = await season()
  assert.equal(summer[0], 1)
  await resume('四季')
  assert.deepEqual(await season(), summer)
  await page.locator('#pause').tap()
  await page.locator('#restart').tap()
  await page.locator('#restart').tap()
  assert.equal((await step(1)).p, 0)
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem('whalesong.lifetime.v1.book')).refrain),
    [74, 69, 76],
  )
  for (const chapter of [9, 10, 11, 12]) {
    await page.evaluate((n) => window.story.start(n), chapter)
    await key.down('Space')
    assert.ok((await step(36)).grounded)
    await key.up('Space')
    assert.ok(await wing.isHidden())
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS',
    wk ? 'WebKit' : 'Chromium',
    'tap, hold, release, rotate, fly I–III, bridge, whale, camera, resume II/V/VII, restart, walk IX–XII',
  )
} finally {
  await browser.close()
}
