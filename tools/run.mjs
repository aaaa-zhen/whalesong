import { chromium } from 'playwright'
const b = await chromium.launch({ channel: 'chrome' })
const [width = 960, height = 560] = String(process.argv[2] || '960x560')
  .split('x')
  .map(Number)
const frameTimes = (process.argv[3] || '2,4.6,7.9,10,17,23,26.5,29,34.9,39,49,55,59,62,66,70,76,81')
  .split(',')
  .map(Number)
try {
  const page = await b.newPage({ viewport: { width, height } })
  page.on('pageerror', (e) => console.log(e))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 400))
  })
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (f) => (f.name === 'tick' ? 0 : raf(f))
  })
  await page.goto('http://127.0.0.1:5173/?silent')
  await page.evaluate(() => {
    window.frames = 0
    game.action('enter')
    game.input.keys.add('KeyW')
    document.querySelector('#loading').remove()
    const style = document.createElement('style')
    style.textContent = '*{transition:none!important}'
    document.body.appendChild(style)
    window.simTime = 0
  })
  for (const at of frameTimes) {
    const result = await page.evaluate((at) => {
      const g = game
      while (window.simTime < at) {
        const target = g.towers[g.state.stage]
        if (target && Math.hypot(target.x - g.pos.x, target.z - g.pos.z) < 10.6) g.action('sing')
        g.update(1 / 60)
        window.simTime += 1 / 60
      }
      g.draw()
      return [g.state.mode, g.state.stage, g.pos.x, g.pos.y, g.pos.z, g.state.day, g.state.finale].map(
        (n) => (typeof n === 'string' ? n : n.toFixed(1)),
      )
    }, at)
    await page.screenshot({ path: 'qa/run' + at + '.png' })
    console.log(at, result.join(', '))
  }
} finally {
  await b.close()
}
