// Short offline checks for the engine, the audio graph and both kinds of input.
// The virtual origin lets us exercise localStorage without using a real server.
import { chromium } from 'playwright'
import { bundle } from './build.mjs'
import assert from 'node:assert/strict'

const [gameHTML, browser] = await Promise.all([
  bundle(true),
  chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' }),
])
const errors = []
async function createPage(mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1140, height: 720 },
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: 'reduce',
  })
  page.on('pageerror', (e) => errors.push(e.stack))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300))
  })
  const url = 'http://whalesong.test/'
  await page.route('**/*', (r) => {
    if (r.request().url() === url)
      return r.fulfill({ contentType: 'text/html; charset=utf-8', body: gameHTML })
    errors.push('Unexpected request ' + r.request().url().slice(0, 160))
    return r.abort()
  })
  await page.goto(url)
  await page.waitForFunction(() => window.game && document.querySelector('#loading.ready'))
  return page
}
async function checkDesktop() {
  const p = await createPage()
  assert.equal(await p.locator('#start-label').textContent(), '开始旅程')
  await p.locator('#start').click()
  const decoded = await p.evaluate(async () => {
    const s = game.sound
    await s.loading
    const meter = s.ctx.createAnalyser()
    s.master.connect(meter)
    const data = new Float32Array(meter.fftSize)
    window.measure = () => {
      meter.getFloatTimeDomainData(data)
      return Math.sqrt(data.reduce((sum, n) => sum + n * n, 0) / data.length)
    }
    return [...s.tracks.map((t) => t.src.buffer.duration), s.codaBuffer.duration]
  })
  assert.deepEqual(
    decoded.map((d) => Math.round(d)),
    [120, 120, 120, 22],
  )
  await p.waitForFunction(() => measure() > 0.006)
  await p.keyboard.press('m')
  await p.waitForFunction(() => measure() < 0.00015)
  await p.keyboard.press('m')
  await p.waitForFunction(() => measure() > 0.006)
  console.log('配乐、终章、实时音效与静音通过')
  await p.keyboard.down('w')
  await p.waitForFunction(() => game.player.speed > 5)
  await p.keyboard.down('Space')
  await p.waitForFunction(() => game.player.glide > 0.62)
  await p.keyboard.up('Space')
  await p.keyboard.up('w')
  await p.keyboard.press('e')
  await p.waitForFunction(() => game.player.lastSong > 0)
  await p.mouse.move(500, 331)
  await p.mouse.down()
  await p.mouse.move(700, 393, { steps: 4 })
  await p.mouse.up()
  await p.waitForFunction(() => Math.abs(game.follow.yaw) > 0.32)
  await p.mouse.wheel(0, 200)
  await p.waitForFunction(() => game.follow.zoom > 0)
  await p.keyboard.press('r')
  await p.waitForFunction(() => Math.abs(game.follow.yaw) < 0.12)
  await p.keyboard.press('h')
  assert.equal(await p.evaluate(() => game.ui.clean), true)
  await p.keyboard.press('h')
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => game.ui.menuOpen && game.sound.ctx.state === 'suspended')
  const before = await p.evaluate(() => game.state.clock)
  await p.locator('#music').focus()
  await p.keyboard.press('Home')
  await p.keyboard.press('ArrowRight')
  await p.locator('#sfx').focus()
  await p.keyboard.press('End')
  await p.locator('#reduce').uncheck()
  assert.equal(await p.evaluate(() => game.state.clock), before)
  await p.locator('#resume').click()
  await p.waitForFunction(() => game.sound.ctx.state === 'running' && game.state.clock > 0)
  await p.reload()
  await p.waitForFunction(() => window.game)
  assert.deepEqual(await p.evaluate(() => [game.sound.music, game.sound.effects, game.follow.reduced]), [
    0.01,
    1,
    false,
  ])
  console.log('移动、滑翔、鸣唱、镜头控制、暂停及偏好恢复通过')
  await p.close()
}
async function checkTouch() {
  const p = await createPage(true)
  await p.locator('#mute').tap()
  await p.locator('#start').tap()
  await p.waitForSelector('body[data-scene=play]')
  const session = await p.context().newCDPSession(p)
  const send = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  const initial = { x: 62, y: 689, id: 12 }
  const north = { ...initial, y: 612 }
  const jump = await p.locator('#pad .jump').boundingBox()
  const feather = { x: jump.x + jump.width / 2, y: jump.y + jump.height / 2, id: 14 }
  await send('touchStart', initial)
  await send('touchMove', north)
  await p.waitForFunction(() => game.input.joyY > 0.94 && game.player.speed > 3)
  await send('touchStart', north, feather)
  await p.waitForFunction(() => game.input.hold && game.player.glide > 0.5 && game.pos.z < 0)
  await send('touchEnd')
  await p.waitForFunction(() => !game.input.hold && game.input.joyY === 0)
  await p.locator('#pad .sing').tap()
  await p.waitForFunction(() => game.player.lastSong > 0)
  await p.setViewportSize({ width: 844, height: 390 })
  await p.waitForFunction(() => game.camera.aspect > 2)
  const drag = { x: 565, y: 147, id: 1 }
  await send('touchStart', drag)
  await send('touchMove', { ...drag, x: 479 })
  await send('touchEnd')
  await p.waitForFunction(() => Math.abs(game.follow.yaw) > 0.2)
  await p.locator('#pad .center').tap()
  await p.waitForFunction(() => Math.abs(game.follow.yaw) < 0.12)
  await p.locator('#pause').tap()
  await p.waitForSelector('#menu.open')
  await p.locator('#resume').tap()
  assert.equal(await p.evaluate(() => game.ui.menuOpen), false)
  await p.close()
  console.log('模拟手机竖屏双指移动与滑翔、鸣唱、横屏转向及菜单通过')
}
async function checkRoute() {
  const p = await createPage()
  const results = await p.evaluate(() => {
    const g = window.game
    g.sound.enabled = false
    g.action('enter')
    let inFlight = 0
    for (let n = 0; n < 60 * 120 && g.state.stage < 3; n++) {
      const stage = g.state.stage
      const last = [3, 7, 12][stage]
      let idx = [0, 3, 7][stage]
      while (idx < last && g.state.collection.has(idx)) idx++
      const dest = idx === last ? g.towers[stage] : g.route.list[idx].pt
      const dx = dest.x - g.pos.x,
        dz = dest.z - g.pos.z,
        d = Math.hypot(dx, dz)
      const angle = Math.atan2(-dx, -dz) - g.follow.yaw
      const speed = d < 2.75 ? 0.55 : 1
      g.input.joyX = -speed * Math.sin(angle)
      g.input.joyY = speed * Math.cos(angle)
      if (idx === last && d < 10.43) g.action('sing')
      g.update(1 / 60)
      if (g.player.glide > 0.5) inFlight++
      if (!g.pos.toArray().every(Number.isFinite)) throw new Error('Invalid position')
    }
    const saved = JSON.parse(localStorage.getItem('whalesong.v1.checkpoint'))
    const finish = [
      g.state.mode,
      g.state.stage,
      g.state.collection.size,
      inFlight > 60,
      saved?.stage,
      saved?.collection.length,
    ]
    g.action('skip')
    const after = g.state.mode
    g.action('roam')
    for (let n = 0; n < 68; n++) g.update(1 / 60)
    g.draw()
    const roam = [g.state.mode, g.pods.friend.root.visible, g.state.finale]
    g.input.keys.add('KeyW')
    g.input.keys.add('Space')
    g.action('jump')
    for (let n = 0; n < 300; n++) g.update(1 / 60)
    const clearance = g.pos.y - g.ground(g.pos.x, g.pos.z).y
    const soar = g.player.sailing && g.player.power > 0.98 && clearance > 15
    g.input.clear()
    for (let n = 0; n < 615; n++) g.update(1 / 60)
    const landed = g.player.grounded && !g.player.sailing
    g.state.day = 4.9999
    g.update(1 / 60)
    const dawn = g.state.day < 0.001 && g.u.uSun.value.toArray().every(Number.isFinite)
    g.action('pause')
    return { finish, after, roam, soar, landed, dawn }
  })
  assert.deepEqual(results, {
    finish: ['ride', 3, 12, true, 3, 12],
    after: 'after',
    roam: ['free', true, 0],
    soar: true,
    landed: true,
    dawn: true,
  })
  console.log('按路线收齐 12 枚星羽、唤醒三座风塔、跳过终章、小鲸相伴、自由飞行与降落通过')
  await p.reload()
  await p.waitForFunction(() => window.game)
  assert.equal(await p.locator('#start-label').textContent(), '继续探索')
  await p.locator('#start').click()
  await p.waitForFunction(() => game.pods.friend.root.visible)
  assert.deepEqual(
    await p.evaluate(() => [game.state.mode, game.state.collection.size, game.player.canSoar]),
    ['free', 12, true],
  )
  await p.keyboard.press('Escape')
  await p.locator('#restart').click()
  assert.equal(await p.evaluate(() => game.state.mode), 'free')
  await p.locator('#restart').click()
  assert.deepEqual(
    await p.evaluate(() => [game.state.mode, game.state.stage, game.state.collection.size]),
    ['play', 0, 0],
  )
  console.log('自由探索存档恢复、二次确认与重开通过')
  await p.close()
}
async function checkRecovery() {
  const p = await createPage(true)
  await p.locator('#start').tap()
  await p.waitForFunction(() => game.sound.ctx?.state === 'running')
  const lost = await p.evaluate(() => {
    window.loss = game.renderer.getContext().getExtension('WEBGL_lose_context')
    if (!window.loss) return false
    game.input.keys.add('KeyW')
    for (let i = 0; i < 115; i++) game.update(1 / 60)
    window.loss.loseContext()
    return true
  })
  assert.ok(lost)
  await p.waitForFunction(
    () =>
      game.ui.menuOpen &&
      game.sound.ctx.state === 'suspended' &&
      !document.querySelector('#retry').hidden,
  )
  const paused = await p.evaluate(() => game.state.clock)
  await p.evaluate(() => window.loss.restoreContext())
  await p.waitForFunction(() => document.querySelector('#loading.ready'))
  assert.equal(await p.evaluate(() => game.state.clock), paused)
  await p.locator('#resume').tap()
  await p.waitForFunction(
    (t) => game.state.clock > t + 0.15 && game.renderer.info.render.calls > 1,
    paused,
  )
  assert.equal(await p.evaluate(() => game.input.keys.size), 0)
  await p.evaluate(() => {
    // Simulate eviction before the ending screen has been dismissed.
    const g = game
    g.state.stage = 2
    g.pos.copy(g.towers[2])
    g.action('sing')
  })
  await p.waitForSelector('body[data-scene="ride"]')
  const total = await p.locator('#total').textContent()
  await p.reload()
  await p.waitForFunction(() => window.game)
  assert.equal(await p.locator('#start-label').textContent(), '继续探索')
  await p.locator('#start').tap()
  await p.waitForSelector('body[data-scene="free"]')
  assert.equal(await p.locator('#total').textContent(), total)
  console.log('图形上下文丢失及恢复、终章刷新与继续探索通过')
  await p.close()
}
try {
  await checkDesktop()
  await checkTouch()
  await checkRoute()
  await checkRecovery()
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}
