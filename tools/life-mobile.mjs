import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const wk = process.argv.includes('wk')
const b = await (wk ? webkit.launch() : chromium.launch({ channel: process.env.CHROME_CHANNEL }))
const p = await b.newPage({
  viewport: wk ? { width: 852, height: 393 } : { width: 840, height: 486 },
  isMobile: true,
  hasTouch: true,
})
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
await p.route('**/*', (r) =>
  r.fulfill({ body: readFileSync('index.html'), contentType: 'text/html;charset=utf-8' }),
)
p.setDefaultTimeout(15000)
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
  console.log('PASS', wk)
} finally {
  await b.close()
}
