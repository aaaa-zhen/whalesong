import fs from 'node:fs'
import { execFileSync as run } from 'node:child_process'
const fix = './src/qa-only.js'
const hook =
  `window.story={start,draw,player,action,state,goal,follow,family,input,ui,sound,camera,whale:pods.whale.root,step(k=1){for(let i=0;i<k;i++)update(1/30)},get read(){return {n,p,s,age,transition,scene:state.mode,goal:goal(),pos:player.pos,partner:family.partner.pos}}}`
fs.writeFileSync(
  fix,
  fs.readFileSync('src/life.js', 'utf8').replace('// QA_HOOK', hook).replace(
    '  tick(last)',
    '  render(0)',
  ),
  { flag: 'wx' },
)
try {
  run('deno', [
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
    'qa/test.js',
    fix,
  ], { stdio: 'inherit' })
  const html = fs.readFileSync('index.html', 'utf8').replace(
    fs.readFileSync('qa/life.js', 'utf8').replace(/<\/script/gi, '<\\/script'),
    () => fs.readFileSync('qa/test.js', 'utf8').replace(/<\/script/gi, '<\\/script'),
  )
  if (!html.includes('window.story=')) throw Error('hook missing')
  fs.writeFileSync('qa/test.html', html)
} finally {
  fs.unlinkSync(fix)
}
