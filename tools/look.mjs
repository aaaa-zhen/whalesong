import { chromium, webkit } from 'playwright'
import { resolve } from 'node:path'
const [name = 'scene', size = '1440x900', script = '', wait = '150', hardware = 'mac'] =
  process.argv.slice(2)
const [width, height, scale = 1] = size.split('x').map(Number)
const wk = hardware === 'wk'
const b = await (wk ? webkit : chromium).launch(
  wk
    ? {}
    : {
        channel: 'chrome',
        args: hardware === 'soft' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [],
      },
)
try {
  const p = await b.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: width <= 820,
  })
  p.on('console', (m) => {
    if (!m.text().includes('favicon')) console.log(m.type(), m.text().substring(0, 2400))
  })
  p.on('pageerror', (err) => console.log(err.stack))
  await p.goto(
    process.env.CHECK_FILE ? 'file://' + resolve('index.html') : 'http://127.0.0.1:5173/?silent',
  )
  await p.waitForTimeout(120)
  if (script) console.log(await p.evaluate('(async()=>{const g=window.game;' + script + '})()'))
  await p.waitForTimeout(+wait)
  await p.screenshot({ path: 'qa/' + name + '.png', timeout: 20000 })
  console.log(
    await p.evaluate(() => window.game && [game.renderer.info.render, game.pos, game.u.uTime.value]),
  )
} finally {
  await b.close()
}
