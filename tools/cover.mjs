import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { bundle } from './build.mjs'
await mkdir('qa', { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1500, height: 1500 } })
  await p.setContent(await bundle(true, true))
  await p.addStyleTag({ content: '#tools,.invitation,.note,#loading{display:none}' })
  await p.waitForFunction(() => window.game?.state?.t > 0.93)
  await p.screenshot({ path: 'qa/cover.jpg', type: 'jpeg', quality: 95 })
} finally {
  await browser.close()
}
