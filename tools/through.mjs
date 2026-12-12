// Play the packaged file at real speed with ordinary key and button events.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
await mkdir('qa', { recursive: true })
const wk = process.argv.includes('--webkit')
const api = wk ? webkit : chromium
const browser = await api.launch(wk ? {} : { channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 795 }, offline: true })
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text())
      errors.push(m.text())
    }
  })
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url())
  })
  await page.goto(pathToFileURL(resolve('index.html')).href)
  await page.waitForSelector('#loading.ready', { state: 'attached' })
  await page.waitForTimeout(550)
  assert.equal(await page.title(), '沙海鲸歌 · Whalesong')
  await page.locator('#help').click()
  await page.locator('#menu.open').waitFor()
  await page.locator('#resume').click()
  await page.waitForTimeout(500)
  await page.locator('#start').click()
  await page.waitForSelector('body[data-scene="play"]')
  await page.keyboard.down('w')
  const start = Date.now()
  for (let step = 1; step <= 3; step++) {
    await page.waitForFunction(
      () => document.querySelector('.hint')?.textContent.includes('鸣唱，唤醒'),
      null,
      { timeout: 52000, polling: 125 },
    )
    await page.keyboard.press('e')
    await page.waitForFunction((v) => document.querySelectorAll('.progress .done').length === v, step, {
      timeout: 2800,
    })
    if (step < 3)
      await page.waitForFunction(
        () => !document.querySelector('.hint')?.textContent.includes('鸣唱，唤醒'),
      )
    console.log('风塔', step, (Date.now() - start) / 1000, 's')
  }
  await page.keyboard.up('w')
  await page.waitForSelector('body[data-scene="ride"]')
  await page.waitForTimeout(9900)
  await page.screenshot({ path: 'qa/' + api.name() + '-flight.png' })
  await page.waitForSelector('body[data-scene="after"]')
  console.log(await page.locator('#result').textContent())
  await page.locator('#roam').click()
  await page.waitForSelector('body[data-scene="free"]')
  await page.keyboard.press('Escape')
  await page.locator('#menu.open').waitFor()
  await page.locator('#restart').click()
  await page.locator('#restart').click()
  await page.waitForSelector('body[data-scene="play"]')
  assert.equal(await page.locator('#total').textContent(), '0')
  assert.equal(await page.locator('.progress .done').count(), 0)
  await page.keyboard.down('w')
  await page.waitForTimeout(2320)
  await page.keyboard.up('w')
  await page.keyboard.press('Escape')
  await page.reload()
  await page.waitForSelector('#loading.ready', { state: 'attached' })
  assert.equal(await page.locator('#start-label').textContent(), '继续旅程')
  await page.locator('#start').click()
  await page.waitForSelector('body[data-scene="play"]')
  assert.ok(+(await page.locator('#total').textContent()) >= 1)
  assert.deepEqual(errors, [])
  console.log(api.name(), '离线通关、自由探索、重新开始、存档恢复通过')
} catch (e) {
  const p = browser.contexts()[0]?.pages()[0]
  if (p) await p.screenshot({ path: 'qa/' + api.name() + '-blocked.png' })
  throw e
} finally {
  await browser.close()
}
