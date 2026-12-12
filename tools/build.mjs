import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const names = ['horizon', 'tide', 'flight', 'sunrise']
const read = (path) => readFile(path, 'utf8')

// One deterministic build produces both the Pages site and the self-contained
// offline game. The website can render before any music has been downloaded.
async function compile(dev, silent) {
  const [html, css, license, metadata, js, files] = await Promise.all([
    read('src/shell.html'),
    read('src/style.css'),
    read('node_modules/three/LICENSE'),
    read('package.json'),
    build({
      entryPoints: ['src/main.js'],
      bundle: true,
      minify: !dev,
      format: 'iife',
      target: ['es2020', 'safari16'],
      charset: 'utf8',
      write: false,
      legalComments: 'inline',
      define: { __DEV__: String(dev) },
    }),
    Promise.all((silent ? [] : names).map((name) => readFile('docs/media/' + name + '.mp3'))),
  ])
  const home = new URL(JSON.parse(metadata).homepage).href
  const share = [
    '<link rel="canonical" href="' + home + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="zh_CN">',
    '<meta property="og:title" content="沙海鲸歌 · Whalesong">',
    '<meta property="og:description" content="新篇《潮汐彼岸》已开启。带小狐穿越沙海、飞越群岛，在极光下唤醒星鲸。">',
    '<meta property="og:url" content="' + home + '">',
    '<meta property="og:image" content="' + new URL('preview.jpg', home).href + '">',
    '<meta property="og:image:alt" content="长耳小狐与鲸群遥望沙海中的风塔">',
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n  ')
  const preview = dev
    ? `if(location.search.includes('preview')){let last;setInterval(async()=>{try{const r=await fetch('/version'); if(!r.ok)return; const next=await r.text();if(last&&last!==next)location.reload();last=next}catch{}},2100)}`
    : ''
  const shell = html
    .replace('/* PREVIEW */', () => preview)
    .replace('/* STYLE */', () => css)
    .replace('/* BUNDLE */', () => js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
    .replace('<meta charset="utf-8">', (meta) => meta + '\n<!--\n' + license.trimEnd() + '\n-->')
  return (online = false) => {
    const score = {}
    for (const [i, data] of files.entries()) {
      if (online) {
        const digest = createHash('sha256').update(data).digest('hex').slice(0, 12)
        score[names[i]] = './media/' + names[i] + '.mp3?v=' + digest
      } else score[names[i]] = data.toString('base64')
    }
    return shell
      .replace('</title>', () => '</title>' + (online ? '\n  ' + share : ''))
      .replace(
        '<!-- SCORE -->',
        () =>
          '<script type="application/json" id="score"' +
          (online ? ' data-files' : '') +
          '>' +
          JSON.stringify(score) +
          '</script>',
      )
  }
}
export async function bundle(dev = false, silent = false, online = false) {
  return (await compile(dev, silent))(online)
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const render = await compile(false, false)
  for (const [filename, online] of [
    ['index.html', false],
    ['docs/index.html', true],
  ]) {
    const html = render(online)
    await writeFile(filename, html)
    console.log(filename + ' · ' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB')
  }
}
