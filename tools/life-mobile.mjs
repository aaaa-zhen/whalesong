import { chromium, webkit } from 'playwright'
import { quietAudio } from './test-audio.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const wk = process.argv.includes('wk')
const b = await (wk ? webkit.launch() : chromium.launch({ channel: process.env.CHROME_CHANNEL }))
const p = await b.newPage({
  viewport: wk ? { width: 852, height: 393 } : { width: 840, height: 486 },
  isMobile: true,
  hasTouch: true,
})
await p.addInitScript(quietAudio)
p.on('pageerror', (e) => {
  process.exitCode = 1
  console.error(e.stack)
})
p.on('console', (m) => {
  if (m.type() === 'error') {
    process.exitCode = 1
    console.error(m.text().slice(0, 550))
  }
})
const page = readFileSync('docs/index.html')
const unexpected = []
await p.route('**/*', (r) => {
  // The title and chapters IV and VI use local instruments.
  if (r.request().resourceType() !== 'document') {
    unexpected.push(r.request().url())
    return r.abort()
  }
  return r.fulfill({ body: page, contentType: 'text/html;charset=utf-8' })
})
p.setDefaultTimeout(45000)
try {
  await p.goto('https://game.test/')
  await p.waitForSelector('#loading.ready', { state: 'attached' })
  assert.equal(await p.evaluate(() => 'story' in window), false)
  const snap = async (i) => {
    await p.waitForTimeout(1050)
    await p.screenshot({ path: 'qa/' + (wk ? 'w' : 'c') + i + '.jpg' })
  }
  await snap('title')
  await p.locator('#tide-entry').tap()
  await snap('map')
  await p.locator('#map-list button').nth(5).tap()
  await p.waitForFunction(
    () => +document.getElementById('veil').style.opacity === 0 && document.body.dataset.chapter === '6',
  )
  await snap(6)
  assert.equal(await p.locator('body').getAttribute('data-scene'), 'play')
  await p.locator('#pause').tap()
  await p.locator('#resume').tap()
  await p.reload()
  await p.waitForSelector('#loading.ready', { state: 'attached' })
  assert.equal(await p.locator('#start-label').textContent(), '继续 · 灯火人间')
  await p.locator('#start').tap()
  await p.waitForSelector('body[data-chapter="6"]')
  await p.locator('#pause').tap()
  await p.locator('#open-map').tap()
  await p.locator('#map-list button').nth(3).tap()
  await p.waitForSelector('body[data-chapter="4"]')
  await p.waitForFunction(() => +document.getElementById('veil').style.opacity === 0)
  await snap(4)
  assert.deepEqual(unexpected, [])
  await p.close()

  // On desktop H hides the HUD. Moving into the narrow layout must expose
  // the touch controls on the first resize, even in the offline build.
  const desktop = await b.newPage({ viewport: { width: 960, height: 600 }, offline: true })
  await desktop.addInitScript(quietAudio)
  await desktop.goto(pathToFileURL('index.html').href)
  await desktop.waitForSelector('#loading.ready', { state: 'attached' })
  await desktop.locator('#start').click()
  await desktop.keyboard.press('h')
  await desktop.waitForSelector('body.clean')
  await desktop.setViewportSize({ width: 360, height: 640 })
  await desktop.waitForSelector('body:not(.clean) #pad .jump')
  assert.match(await desktop.locator('#intent').textContent(), /羽翼/)
  await desktop.locator('#pause').click()
  await desktop.waitForSelector('#menu.open')
  assert.match(await desktop.locator('.goal').textContent(), /羽翼/)
  await desktop.setViewportSize({ width: 960, height: 600 })
  await desktop.waitForFunction(() => document.querySelector('.goal').textContent.includes('空格'))
  console.log('PASS', wk ? 'WebKit' : 'Chromium', 'published page, mobile menus, offline resize')
} finally {
  await b.close()
}
