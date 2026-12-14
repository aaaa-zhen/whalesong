// Exercise the shipped Pages HTML at a repository subpath. In the local test,
// withhold all downloads through the first notes and stagger the third track.
import { chromium, webkit } from 'playwright'
import { quietAudio } from './test-audio.mjs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'

const live = process.argv.includes('--live')
const webkitMode = process.argv.includes('--webkit')
const full = process.argv.includes('--play')
const { homepage: home } = JSON.parse(await readFile('package.json', 'utf8'))
const url = live ? home : 'https://play.test/whalesong/'
const html = await readFile('docs/index.html', 'utf8')
const version = createHash('sha256').update(html).digest('hex').slice(0, 12)
assert.ok(
  Buffer.byteLength(html) < 900000 && gzipSync(html).length < 260000,
  'Keep music out of the critical path',
)
assert.ok(html.includes('id="score" data-files'))
const offline = await readFile('index.html', 'utf8')
assert.ok(!offline.includes('data-files>') && offline.includes('id="score">'))
for (const track of ['horizon', 'tide', 'flight']) {
  const file = 'media/' + track + '.mp3'
  const bytes = await readFile('docs/' + file)
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12)
  assert.ok(html.includes('./' + file + '?v=' + hash))
  assert.ok(offline.includes(bytes.toString('base64')))
}
const browser = webkitMode
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.CHROME_CHANNEL })
try {
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    viewport: { width: 390, height: 844 },
  })
  const errors = [],
    requests = [],
    responses = new Set()
  p.on('request', (r) => {
    if (r.url().includes('.mp3')) requests.push(r.url())
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('无法载入配乐')) errors.push(m.text().slice(0, 260))
  })
  p.on('response', (r) => {
    if (!r.url().startsWith('http')) return
    if (!r.url().startsWith(url) || !r.ok()) errors.push(r.url() + ' ' + r.status())
    if (r.url().includes('.mp3')) responses.add(new URL(r.url()).pathname)
  })
  await p.addInitScript(quietAudio, true)
  let release, allowAudio
  const hold = new Promise((resolve) => {
    allowAudio = resolve
  })
  const gate = new Promise((resolve) => {
    release = resolve
  })
  if (!live)
    await p.route('**/*', async (r) => {
      const address = r.request().url()
      if (address === url) return r.fulfill({ body: html, contentType: 'text/html;charset=utf-8' })
      const asset = address.slice(url.length).split('?')[0]
      if (!address.startsWith(url) || !/^media\/(tide|flight|horizon)\.mp3$/.test(asset)) {
        errors.push(address.slice(0, 120))
        return r.abort()
      }
      await hold
      if (asset === 'media/flight.mp3') await gate
      return r.fulfill({ path: 'docs/' + asset, contentType: 'audio/mpeg' })
    })
  const resp = await p.goto(live ? url + '?v=' + version : url, { timeout: 120000 })
  assert.equal(resp.status(), 200)
  assert.ok((await resp.text()) === html, 'The served site does not match this build')
  await p.waitForSelector('#loading.ready', { state: 'attached' })
  assert.equal(await p.evaluate(() => typeof window.story), 'undefined')
  const onTitle = await p.evaluate(() => window.audioState?.() === 'running')
  const audible = () =>
    p.waitForFunction(() => window.scoreLevel?.() > 0.002 && window.output?.() > 0.002, null, {
      timeout: 20000,
    })
  if (onTitle) await audible()
  assert.deepEqual(requests, [], 'Downloading music on the title screen')
  await p.locator('#start').tap()
  await p.waitForSelector('body[data-scene="play"]')
  await audible()
  console.log(
    webkitMode ? 'WebKit' : 'Chrome',
    onTitle ? '标题页自动播放' : '首次触摸启动',
    '配乐及总输出均有音频信号',
    await p.evaluate(() => [window.scoreLevel(), window.output()]),
  )
  if (!live) {
    await p.waitForFunction(() => document.querySelector('#veil').style.opacity === '0', null, {
      timeout: 45000,
    })
    await p.locator('#pause').tap()
    await p.locator('#resume').tap()
    assert.equal(await p.evaluate(() => window.stems.length), 0)
    allowAudio()
    await p.waitForFunction(() => window.stems.length >= 2)
    await p.waitForFunction(() => window.playhead() - window.stems[0][0] > 0.6)
    assert.equal(await p.evaluate(() => window.stems.length), 2)
    release()
  }
  async function checkTracks() {
    const timeout = live ? 360000 : 25000
    await p.waitForFunction(() => window.stems.length === 3, null, { timeout })
    const stems = await p.evaluate(() => window.stems)
    assert.ok(
      stems.every(([time, offset, duration]) => {
        const delta = time - offset - (stems[0][0] - stems[0][1])
        return Math.abs(delta - duration * Math.round(delta / duration)) < 0.002
      }),
    )
    if (!live) assert.ok(stems[2][1] > 0.05)
    assert.equal(responses.size, 3)
    if (!live) assert.equal(requests.length, 3)
    console.log(
      live ? '公开网页' : '模拟慢速网络',
      webkitMode ? 'WebKit' : 'Chrome',
      '三个音频文件已加载，三声部节拍对齐',
    )
    await audible()
  }
  if (!live) await checkTracks()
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
      const blocks = ['#folio', '#tools', '.jump', '.sing', '.center', '#stick']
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
    const center = async (selector, id) => {
      const { x, y, width, height } = await p.locator(selector).boundingBox()
      return { x: x + width / 2, y: y + height / 2, id }
    }
    for (let i = 1; i <= 3; i++) {
      await p.waitForSelector('body[data-chapter="' + i + '"]')
      const point = await center('#stick', 1)
      const forward = { ...point, y: point.y - 60 }
      await send('touchStart', point)
      await send('touchMove', forward)
      await send('touchStart', forward, await center('.jump', 2))
      await p.waitForFunction(
        () => document.querySelector('.hint')?.textContent.includes('唤醒风塔'),
        null,
        { timeout: 55000 },
      )
      await send('touchEnd')
      await p.locator('.sing').tap()
      await p.waitForSelector('body[data-chapter="' + (i + 1) + '"]')
      console.log('触屏唤醒风塔', i)
    }
    console.log('双指操控通过前三章')
  }
  if (live) await checkTracks()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
