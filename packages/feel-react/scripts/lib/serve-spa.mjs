// Sirve una SPA ya construida: node serve-spa.mjs <carpeta> <puerto>. Lo que no es un archivo es index.html.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const [dir, port] = process.argv.slice(2);
const TYPES = { '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };

http
  .createServer((request, response) => {
    const asked = path.join(dir, path.normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname)));
    const file = fs.existsSync(asked) && fs.statSync(asked).isFile() ? asked : path.join(dir, 'index.html');
    fs.readFile(file, (error, body) => {
      response.writeHead(error ? 404 : 200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      response.end(error ? '' : body);
    });
  })
  .listen(Number(port));
