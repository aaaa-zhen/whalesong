import { webkit } from 'playwright'
import { quietAudio } from './test-audio.mjs'
import fs from 'node:fs'
const b = await webkit.launch()
const p = await b.newPage({ hasTouch: true, isMobile: true, viewport: { width: 852, height: 393 } })
await p.addInitScript(quietAudio)
p.on('pageerror', (e) => {
  process.exitCode = 1
  console.error(e.stack)
})
p.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 550))
})
await p.route(
  '**/*',
  (r) => r.fulfill({ body: fs.readFileSync('qa/test.html'), contentType: 'text/html;charset=utf-8' }),
)
try {
  await p.goto('https://game.test/')
  await p.waitForSelector('#loading.ready', { state: 'attached' })
  await p.locator('#start').tap()
  let last = '', done = false
  for (let i = 0; i < 76; i++) {
    const z = await p.evaluate(() => {
      const g = window.story
      const go = (k = 1) => g.step(k), get = () => g.read, sing = () => g.action('sing')
      const { n, p, s, scene, transition } = get()
      if (scene === 'after') return 'end'
      if (transition) {
        go(Math.ceil(30 * (1.3 + transition.wait)))
        return 'next'
      }
      if (n === 12 && p > 0) {
        if (p === 1) go(s < 2 ? 121 : 155)
        else go(s < 3 ? 101 : s < 8 ? 170 : 140)
      } else if (!g.goal()) {
        go(246)
        if (n === 10) {
          g.input.keys.add('KeyW')
          go(6)
          g.input.keys.clear()
        } else sing()
      } else {
        if (s < .5) go(43)
        const key = g.input.keys, fly = n === 5
        const reach = [0, 10, 10, 10, 9, 0, 1.15, 1.25, 1.75, 2, 1, 2, 3][n]
        let j = 0
        for (; j < 1800; j++) {
          const { pos: a, goal: q, p: ph, n: id } = get()
          if (!q || ph !== p || id !== n) break
          const d = Math.hypot(a.x - q.x, a.z - q.z)
          if (d < reach) break
          if (j % 24 === 0) g.action('center')
          if (!j) go(7)
          key.add('KeyW')
          if (fly) key.add('Space')
          go()
        }
        key.clear()
        if (j >= 1800) throw new Error('stuck ' + JSON.stringify(get()))
        go(n === 9 ? 114 : 23)
        if (!fly && n !== 11) sing()
      }
      g.draw()
      let out = get()
      return [out.n, out.p, Math.round(out.s), out.scene, out.pos.x.toFixed(1), out.pos.z.toFixed(1)]
    })
    console.log(z)
    if (z === 'end') {
      done = true
      console.log('PASS 12')
      break
    }
    if (z === 'next') continue
    if (z[0] < 6) continue
    if (last === z.slice(0, 3).join('.')) throw Error('step stuck')
    last = z.slice(0, 3).join('.')
    if (!process.argv.includes('fast') && (![4, 5].includes(z[0]) || [1, 3].includes(z[1]))) {
      await p.waitForTimeout(180)
      await p.screenshot({ path: 'qa/ch' + z.slice(0, 3).join('-') + '.jpg' })
    }
  }
  if (!done) throw Error('did not reach the ending')
} finally {
  await b.close()
}
