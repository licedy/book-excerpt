import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const port = Number(process.env.PORT) || 3000;

const ROUTES = {
  '/': { file: path.join(__dirname, 'index.html'), type: 'text/html; charset=utf-8' },
  '/index.html': { file: path.join(__dirname, 'index.html'), type: 'text/html; charset=utf-8' },
  '/preview': { file: path.join(__dirname, 'index.html'), type: 'text/html; charset=utf-8' },
  '/preview/': { file: path.join(__dirname, 'index.html'), type: 'text/html; charset=utf-8' },
  '/preview/index.html': { file: path.join(__dirname, 'index.html'), type: 'text/html; charset=utf-8' },
  '/manifest.json': { file: path.join(rootDir, 'manifest.json'), type: 'application/json; charset=utf-8' },
  '/CHANGELOG.md': { file: path.join(rootDir, 'CHANGELOG.md'), type: 'text/markdown; charset=utf-8' },
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const target = ROUTES[urlPath];
  if (!target) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  fs.readFile(target.file, (err, content) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
      return;
    }
    res.writeHead(200, { 'Content-Type': target.type, 'Cache-Control': 'no-store' });
    res.end(content);
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`[preview] static release page listening on http://0.0.0.0:${port}`);
});
