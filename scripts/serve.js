// 本地静态服务器：替代临时 python -m http.server，供预览/测试常驻使用。
// 用法：node scripts/serve.js [port]  或  npm run serve
// 监听地址默认 0.0.0.0：手机/其它设备需要走局域网 IP 访问，只绑 127.0.0.1
// 会让真机测试直接连不上（python -m http.server 默认就是 0.0.0.0）。
// 想只允许本机访问时设 HOST=127.0.0.1。
const http = require('http')
const fs = require('fs')
const os = require('os')
const path = require('path')

// 入口 HTML 在仓库根目录，静态资源在 public/ 下；服务根目录取仓库根，
// 页面通过 <base href="public/"> 把相对资源请求解析到 public/。
const ROOT = path.join(__dirname, '..')
const PORT = Number(process.argv[2] || process.env.PORT || 9008)
const HOST = process.env.HOST || '0.0.0.0'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.dat': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.m4v': 'video/x-m4v',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

const server = http.createServer((req, res) => {
  let pathname
  try {
    pathname = decodeURIComponent((req.url || '/').split('?')[0])
  } catch (e) {
    res.writeHead(400).end('Bad Request')
    return
  }
  if (pathname === '/') pathname = '/index.html'
  const file = path.resolve(ROOT, '.' + pathname)
  // 防目录穿越：解析后的绝对路径必须仍在 public 内。
  if (!file.startsWith(ROOT + path.sep) && file !== ROOT) {
    res.writeHead(403).end('Forbidden')
    return
  }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404 Not Found')
      return
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
    })
    fs.createReadStream(file).pipe(res)
  })
})

server.on('error', (e) => {
  console.error('[serve] 启动失败：' + e.message)
  process.exitCode = 1
})

// 局域网 IPv4 地址：真机测试时要输这个，而不是 127.0.0.1。
function lanAddresses () {
  const out = []
  const nets = os.networkInterfaces()
  Object.keys(nets).forEach((name) => {
    (nets[name] || []).forEach((net) => {
      if (net.family === 'IPv4' && !net.internal) {
        out.push(net.address)
      }
    })
  })
  return out
}

server.listen(PORT, HOST, () => {
  console.log(`[serve] ${ROOT}`)
  console.log(`[serve] 监听 ${HOST}:${PORT}`)
  console.log(`[serve] 本机  http://127.0.0.1:${PORT}/`)
  if (HOST === '0.0.0.0') {
    lanAddresses().forEach((ip) => {
      console.log(`[serve] 局域网 http://${ip}:${PORT}/`)
    })
  }
})

process.on('SIGTERM', () => server.close(() => process.exit(0)))
