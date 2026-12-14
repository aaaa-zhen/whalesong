import { existsSync, mkdirSync, readFileSync as read, writeFileSync as write } from 'node:fs'
import { execFileSync as run } from 'node:child_process'
import { createHash } from 'node:crypto'
const str = (x) => read(x, 'utf8')
mkdirSync('qa', { recursive: true })
if (!existsSync('qa/three/build/three.module.js')) {
  const { resolved, integrity } = JSON.parse(str('package-lock.json')).packages['node_modules/three']
  run('curl', ['-fsSL', '--retry', '2', resolved, '-o', 'qa/three.tgz'])
  if ('sha512-' + createHash('sha512').update(read('qa/three.tgz')).digest('base64') !== integrity) {
    throw Error('integrity')
  }
  mkdirSync('qa/three', { recursive: true })
  run('tar', [
    '-xzf',
    'qa/three.tgz',
    '--strip-components',
    '1',
    '-C',
    'qa/three',
    'package/build/three.module.js',
    'package/build/three.core.js',
    'package/LICENSE',
  ])
}
write('qa/import.json', JSON.stringify({ imports: { three: './three/build/three.module.js' } }))
run(
  'deno',
  [
    'bundle',
    '--no-config',
    '--no-lock',
    '--no-npm',
    '--no-remote',
    '--import-map',
    'qa/import.json',
    '--platform',
    'browser',
    '--minify',
    '--format',
    'iife',
    '-o',
    'qa/life.js',
    'src/life.js',
  ],
  { stdio: 'inherit' },
)
const html = str('src/shell.html')
  .replace('/* STYLE */', () => str('src/style.css') + '\n' + str('src/life.css'))
  .replace('/* BUNDLE */', () => str('qa/life.js').replace(/<\/script/gi, '<\\/script'))
  .replace('<meta charset="utf-8">', (m) => m + '\n<!--\n' + str('qa/three/LICENSE') + '\n-->')
// Pages can start before the music arrives. Keep the local build portable,
// with the same three looping stems embedded for offline playback.
const files = {},
  embedded = {}
for (const key of ['horizon', 'tide', 'flight']) {
  const path = 'media/' + key + '.mp3'
  const bytes = read('docs/' + path)
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12)
  files[key] = './' + path + '?v=' + hash
  embedded[key] = bytes.toString('base64')
}
for (const [path, score] of [
  ['docs/index.html', files],
  ['index.html', embedded],
]) {
  const mode = score === files ? ' data-files' : ''
  const manifest =
    '<script type="application/json" id="score"' + mode + '>' + JSON.stringify(score) + '</script>'
  const page = html.replace('<!-- SCORE -->', () => manifest)
  write(path, page)
  console.log(path, Buffer.byteLength(page), 'bytes')
}
