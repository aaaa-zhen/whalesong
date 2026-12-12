// Real-time playthrough using the public UI only. The WebKit run uses
// keyboard controls. Chrome holds the thumbstick while tapping a second finger.
import { readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'

const wk = process.argv.includes('--webkit')
const live = process.argv.includes('--live')
const { homepage, version } = JSON.parse(await readFile('package.json', 'utf8'))
const source = live ? homepage + '?voyage=tides&v=' + version : pathToFileURL(resolve('index.html')).href
const api = wk ? webkit : chromium
const browser = await api.launch(wk ? {} : { channel: process.env.CHROME_CHANNEL || 'chrome' })
const page = await browser.newPage({
  offline: !live,
  hasTouch: !wk,
  isMobile: !wk,
  viewport: wk ? { width: 1180, height: 715 } : { width: 390, height: 844 },
})
const fails = []
const prefix = 'qa/' + api.name() + (live ? '-live' : '') + '-tides'
const press = async (selector) => (wk ? page.locator(selector).click() : page.locator(selector).tap())
const scene = (mode) => page.waitForSelector('body[data-scene="' + mode + '"]', { timeout: 35000 })
const count = (n) =>
  page.waitForFunction((n) => Number(document.querySelector('#total').textContent) === n, n, {
    timeout: 12000,
  })
const hint = (what) =>
  page.waitForFunction((what) => document.querySelector('.hint')?.textContent.includes(what), what, {
    timeout: 29500,
  })
const began = Date.now()
const log = (...msg) => console.log(Math.round((Date.now() - began) / 1000) + 's', ...msg)
page.on('pageerror', (e) => fails.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error' || m.text().includes('INVALID_OPERATION')) fails.push(m.text().slice(0, 210))
})
try {
  await mkdir('qa', { recursive: true })
  const cdp = wk ? null : await page.context().newCDPSession(page)
  const points = []
  const event = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  async function addFinger(x, y) {
    points.push({ id: points.length + 1, x, y })
    await event('touchStart')
  }
  async function touchButton(sel) {
    const { x, y, width, height } = await page.locator(sel).boundingBox()
    await addFinger(x + width / 2, y + height / 2)
  }
  async function walk(fly = false) {
    if (wk) {
      await page.keyboard.down('w')
      if (fly) await page.keyboard.down('Space')
    } else {
      const { height } = page.viewportSize()
      await addFinger(68, height - 85)
      points[0].y -= 66
      await event('touchMove')
      if (fly) await touchButton('.jump')
    }
  }
  async function sing() {
    if (wk) await page.keyboard.press('e')
    else {
      await touchButton('.sing')
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [points.pop()] })
    }
  }
  async function release() {
    if (wk) {
      await page.keyboard.up('w')
      await page.keyboard.up('Space')
    } else {
      points.length = 0
      await event('touchEnd')
    }
  }
  const snap = (tag) => page.screenshot({ path: prefix + '-' + tag + '.jpg', type: 'jpeg', quality: 92 })
  const response = await page.goto(source, { timeout: 120000 })
  if (live) assert.ok((await response.text()) === (await readFile('docs/index.html', 'utf8')))
  await page.waitForSelector('#loading.ready', { state: 'attached' })
  assert.equal(await page.evaluate(() => typeof window.game), 'undefined')
  await press(live ? '#start' : '#tide-entry')
  await scene('play')
  assert.equal(await page.locator('#area').textContent(), '镜潮莲湾')
  await walk()
  for (let i = 1; i <= 5; i++) {
    await hint('唤醒潮莲')
    await sing()
    await count(i)
    log('潮莲', i)
    if (i < 5)
      await page.waitForFunction(
        () => !document.querySelector('.hint.show')?.textContent.includes('唤醒潮莲'),
      )
    if (i === 1) await snap('bloom')
  }
  await release()
  await scene('ride')
  await scene('after')
  assert.equal(await page.locator('.after h2').textContent(), '一湾花开')
  await press('#next')
  await scene('play')
  if (!wk) await page.setViewportSize({ width: 844, height: 390 })
  await hint('乘风穿过金环')
  await walk(true)
  for (let i = 1; i <= 8; i++) {
    await count(i)
    log('风环', i)
    if (i === 3) await snap('glide')
  }
  await release()
  await scene('ride')
  await press('#skip')
  await scene('after')
  await press('#next')
  await scene('play')
  if (!wk) await page.setViewportSize({ width: 390, height: 844 })
  await walk()
  for (let i = 1; i <= 6; i++) {
    await hint('召来星鳐')
    await sing()
    await count(i)
    log('星鳐', i)
    await page.waitForFunction(() => !document.querySelector('.hint').textContent.includes('召来星鳐'))
    if (i === 3) {
      await release()
      await press('#pause')
      await press('#open-map')
      await page.waitForSelector('#atlas.open')
      await snap('map')
      await page.reload({ timeout: 120000 })
      await page.waitForSelector('#loading.ready', { state: 'attached' })
      await press('#start')
      await scene('play')
      await count(3)
      log('重新打开网页后保留三只星鳐')
      await walk()
    }
  }
  await hint('点亮星盘')
  await sing()
  await release()
  await scene('ride')
  await page.waitForSelector('.caption.show')
  await page.waitForTimeout(9600)
  await snap('whale')
  await scene('after')
  assert.equal(await page.locator('.after h2').textContent(), '星海有歌')
  await press('#next')
  await scene('free')
  await press('#pause')
  await press('#open-map')
  await press('#level-4')
  await scene('free')
  await count(5)
  await press('#pause')
  await press('#open-map')
  await press('#level-3')
  await scene('play')
  await count(0)
  assert.equal(await page.locator('#area').textContent(), '流金沙丘')
  assert.deepEqual(fails, [])
  log(api.name(), live ? '线上' : '离线', '新篇三关、读档、结局、自由飞行和返回沙海通过')
} catch (error) {
  console.error(
    fails.slice(0, 5),
    await page.locator('.hint').textContent(),
    await page.locator('#total').textContent(),
  )
  await page.screenshot({ path: prefix + '-blocked.jpg', type: 'jpeg', quality: 92 })
  throw error
} finally {
  await browser.close()
}
