import { readFile } from 'node:fs/promises'
import http from 'node:http'
const port = Number(process.env.PORT || 5173)
const host = process.env.HOST || '127.0.0.1'
http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname === '/version') {
      res.writeHead(200, { 'Cache-Control': 'no-store' })
      res.end(await readFile('qa/version.txt', 'utf8').catch(() => '1'))
      return
    }
    const music = /^\/media\/(horizon|tide|flight)\.mp3$/.test(url.pathname)
    if (!music && !['/', '/index.html'].includes(url.pathname)) {
      res.writeHead(404).end()
      return
    }
    try {
      const page = await readFile(music ? 'docs' + url.pathname : 'docs/index.html')
      res
        .writeHead(200, {
          'Content-Type': music ? 'audio/mpeg' : 'text/html; charset=utf-8',
          'Content-Length': page.length,
          'Cache-Control': music ? 'public, max-age=3600' : 'no-store',
        })
        .end(page)
    } catch (err) {
      console.error(err)
      res.writeHead(500).end(String(err))
    }
  })
  .listen(port, host, () => console.log('沙海鲸歌  http://' + host + ':' + port))
