import fs from 'node:fs';
import path from 'node:path';
import type { Plugin, PreviewServer, ViteDevServer } from 'vite';

// The pictures of the contract examples (`feel contract examples`), referenced by the mocks as /feel-media/…. They
// live in mocks/feel-media/, outside public/: served in development and in `vite preview` (the acceptance and the
// design gates build without MSW and serve with preview), and emitted only by a build with mocks
// (VITE_API_MOCKS=true). A build against the backend does not ship them.

const DIR = path.resolve('mocks/feel-media');
const TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const filesIn = (dir: string): string[] =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesIn(path.join(dir, entry.name)) : [path.join(dir, entry.name)]))
    : [];

function serve(server: ViteDevServer | PreviewServer) {
  server.middlewares.use('/feel-media', (req, res, next) => {
    const file = path.join(DIR, decodeURIComponent((req.url ?? '').split('?')[0] ?? ''));
    if (!file.startsWith(DIR) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      next();
      return;
    }
    res.setHeader('Content-Type', TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
}

export function feelMedia(): Plugin {
  return {
    name: 'feel-media',
    configureServer: serve,
    configurePreviewServer: serve,
    generateBundle() {
      if (process.env.VITE_API_MOCKS !== 'true') return;
      for (const file of filesIn(DIR)) {
        this.emitFile({ type: 'asset', fileName: `feel-media/${path.relative(DIR, file).split(path.sep).join('/')}`, source: fs.readFileSync(file) });
      }
    },
  };
}
