// Exercise the shipped Pages HTML at a repository subpath. In the local test,
// release the third track only after the other two have started playing.
import { chromium, webkit } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { bundle } from './build.mjs'

const live = process.argv.includes('--live')
const webkitMode = process.argv.includes('--webkit')
const full = process.argv.includes('--play')
const home = JSON.parse(await readFile('package.json', 'utf8')).homepage
const url = live ? home : 'https://play.test/whalesong/'
const html = await readFile('docs/index.html', 'utf8')
assert.ok(html === (await bundle(false, false, true)), 'Run npm run build to update docs/index.html')
assert.ok(html.length < 900000)
assert.ok(html.includes('<meta property="og:url" content="' + home + '">'))
const browser = webkitMode
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    viewport: { width: 390, height: 844 },
  })
  const errors = [],
    responses = new Set()
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('无法载入配乐')) errors.push(m.text().slice(0, 260))
  })
  p.on('response', (r) => {
    if (!r.url().startsWith('http')) return
    if (!r.url().startsWith(url) || !r.ok()) errors.push(r.url() + ' ' + r.status())
    if (r.url().includes('.mp3')) responses.add(new URL(r.url()).pathname)
  })
  // Monitor Web Audio scheduling without altering timing or the decoded samples.
  await p.addInitScript(() => {
    window.stems = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration > 110) {
        window.stems.push([args[0], args[1] || 0])
        window.playhead = () => this.context.currentTime
      }
      return start.apply(this, args)
    }
  })
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  if (!live)
    await p.route('**/*', async (r) => {
      const address = r.request().url()
      if (address === url) return r.fulfill({ body: html, contentType: 'text/html;charset=utf-8' })
      const asset = address.slice(url.length).split('?')[0]
      if (!address.startsWith(url) || !/^media\/(tide|flight|horizon|sunrise)\.mp3$/.test(asset)) {
        errors.push(address.slice(0, 120))
        return r.abort()
      }
      if (asset === 'media/flight.mp3') await gate
      return r.fulfill({ path: 'docs/' + asset, contentType: 'audio/mpeg' })
    })
  const resp = await p.goto(url)
  assert.equal(resp.status(), 200)
  assert.ok((await resp.text()) === html, 'The served site does not match this build')
  await p.waitForSelector('#loading.ready', { state: 'attached' })
  assert.equal(await p.evaluate(() => typeof window.game), 'undefined')
  await p.locator('#start').tap()
  await p.waitForSelector('body[data-scene="play"]')
  await p.waitForFunction(() => window.stems.length >= 2)
  if (!live) {
    await p.waitForFunction(() => document.querySelector('.teach.show'))
    await p.waitForFunction(() => window.playhead() - window.stems[0][0] > 0.6)
    assert.equal(await p.evaluate(() => window.stems.length), 2)
    release()
  }
  await p.waitForFunction(() => window.stems.length === 3)
  const stems = await p.evaluate(() => window.stems)
  assert.ok(stems.every(([time, offset]) => Math.abs(time - offset - stems[0][0]) < 0.002))
  if (!live) assert.ok(stems[2][1] > 0.05)
  await p.waitForFunction(
    () => performance.getEntriesByType('resource').filter((x) => x.name.includes('.mp3')).length >= 4,
  )
  assert.equal(responses.size, 4)
  console.log(
    live ? '公开网页' : '模拟慢速网络',
    webkitMode ? 'WebKit' : 'Chrome',
    '四个音频文件已加载，三声部节拍对齐',
  )
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [390, 844],
    [430, 932],
    [568, 320],
    [667, 375],
    [844, 390],
    [932, 430],
    [1024, 768],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForFunction((w) => innerWidth === w, width)
    await p.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))))
    const ok = await p.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect()
      const blocks = ['.counter', '.progress', '#tools', '.jump', '.sing', '.center', '#stick']
      for (let i = 0; i < blocks.length; i++) {
        const a = rect(blocks[i])
        if (a.x < 0 || a.y < 0 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) return blocks[i]
        for (const other of blocks.slice(i + 1)) {
          const b = rect(other)
          if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
            return blocks[i] + ' / ' + other
        }
      }
      return true
    })
    assert.equal(ok, true, 'Overlapping controls at ' + width + 'x' + height + ': ' + ok)
    if (width === 568 || width === 320 || width === 844) {
      await p.locator('#pause').tap()
      await p.waitForSelector('#menu.open')
      assert.ok(
        await p.locator('.dialog').evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
        'Menu clipped at ' + width + 'x' + height,
      )
      await p.locator('#resume').tap()
    }
  }
  console.log('横竖屏切换、按钮位置和小屏暂停菜单通过')
  if (full) {
    assert.equal(webkitMode, false, 'The touch drag test uses Chrome')
    const cdp = await p.context().newCDPSession(p)
    const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    const point = { x: 65, y: 716, id: 43 }
    for (let i = 1; i <= 3; i++) {
      if (i > 1)
        await p.waitForFunction(
          (level) => document.querySelector('.chapter.show #number')?.textContent === level,
          'I'.repeat(i),
        )
      await send('touchStart', point)
      await send('touchMove', { ...point, y: 640 })
      await p.waitForFunction(
        () => document.querySelector('.hint')?.textContent.includes('唤醒风塔'),
        null,
        { timeout: 55000 },
      )
      await send('touchEnd')
      await p.locator('.sing').tap()
      await p.waitForFunction(
        (count) => document.querySelectorAll('.progress .done').length === count,
        i,
        { timeout: 3500 },
      )
      console.log('触屏唤醒风塔', i)
    }
    await p.waitForSelector('body[data-scene="ride"]')
    await p.locator('#skip').tap()
    await p.waitForSelector('body[data-scene="after"]')
    console.log(await p.locator('#result').textContent())
    await p.locator('#roam').tap()
    await p.waitForSelector('body[data-scene="free"]')
    console.log('触屏全流程通关和自由探索通过')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
