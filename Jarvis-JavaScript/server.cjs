const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const base = __dirname;
const port = Number(process.env.PORT || 3033);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };
http.createServer((req, res) => {
  let file;
  try {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    file = path.resolve(base, '.' + (name === '/' ? '/index.html' : name));
    const relative = path.relative(base, file);
    if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Outside root');
  } catch { res.writeHead(400); res.end('Bad request'); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    res.end(data);
  });
}).listen(port, '127.0.0.1', () => console.log(`Jarvis preview: http://127.0.0.1:${port}`));
