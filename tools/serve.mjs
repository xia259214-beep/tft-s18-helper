/* 云顶助手 · 零依赖本地静态服务器
   用途：ES Modules 无法通过 file:// 打开，本地开发必须走 HTTP。
   用法：
     node tools/serve.mjs            # http://127.0.0.1:5173
     node tools/serve.mjs 8080       # 指定端口
     node tools/serve.mjs 5173 --host # 监听 0.0.0.0，手机同 Wi-Fi 可访问
*/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
/* 优先级：命令行端口 > PORT 环境变量（发布沙箱） > 默认 5173；
   设置了 PORT 或 --host 时绑定 0.0.0.0（云发布要求），纯本地默认仍走 127.0.0.1 */
const port = Number(args.find(a => /^\d+$/.test(a)) || process.env.PORT || 5173);
const host = (args.includes('--host') || process.env.PORT) ? '0.0.0.0' : '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('400 Bad Request');
  }
  if (pathname === '/') pathname = '/index.html';

  /* 云发布沙箱为增量同步，本地已删除的调试临时文件（_shot*）会残留在沙箱里，
     这里统一拦截返回 404；本地与线上行为一致 */
  if (pathname.startsWith('/_shot')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404 Not Found: ' + pathname);
  }

  const file = path.normalize(path.join(ROOT, pathname));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('403 Forbidden');
  }

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found: ' + pathname);
    }
    res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Access-Control-Allow-Origin', '*');
    fs.createReadStream(file).pipe(res);
  });
});

server.listen(port, host, () => {
  const shown = host === '0.0.0.0' ? '本机 IP' : '127.0.0.1';
  console.log(`云顶助手本地预览已启动：http://${shown}:${port}/index.html?sharecode=WMGGSW3OBW`);
  console.log('停止：Ctrl + C');
});
