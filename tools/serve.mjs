import { readFile } from 'node:fs/promises'
import http from 'node:http'
import { bundle } from './build.mjs'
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
    if (!['/', '/index.html'].includes(url.pathname)) {
      res.writeHead(404).end()
      return
    }
    try {
      const page = await bundle(true, url.searchParams.has('silent'))
      res
        .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        .end(page)
    } catch (err) {
      console.error(err)
      res.writeHead(500).end(String(err))
    }
  })
  .listen(port, host, () => console.log('沙海鲸歌  http://' + host + ':' + port))
