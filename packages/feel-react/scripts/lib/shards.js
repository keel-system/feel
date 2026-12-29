// La aceptación generada, repartida: el proyecto la ejecuta con un solo worker porque el servidor de mocks guarda estado, así
// que cada parte tiene su propia copia de la app construida, su servidor de mocks y sus puertos. Sirve para cualquier app web
// de feel: los puertos 4317/4318 van escritos en lo construido (o en las pruebas) y se cambian en la copia.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SERVE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'serve-spa.mjs');
const APP_PORT = 4317;

const files = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));

// Los puertos ya dados: el sistema puede volver a ofrecer uno que se soltó y que su parte aún no ocupa, y dos partes acabarían
// contra el mismo servidor.
const given = new Set();

export const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer().once('error', reject);
    server.listen(0, () => {
      const { port } = server.address();
      server.close(() => {
        if (given.has(port)) return resolve(freePort());
        given.add(port);
        resolve(port);
      });
    });
  });

/** Las direcciones de la aceptación, a los puertos de una parte. De una pasada: un puerto nuevo puede empezar por 4317 (43177). */
export const movePorts = (text, { app, mocks }) => text.replace(/localhost:(4317|4318)(?!\d)/g, (_, port) => `localhost:${Number(port) === APP_PORT ? app : mocks}`);

async function listening(port) {
  for (let i = 0; i < 100; i++) {
    const open = await new Promise((resolve) => {
      const socket = net.connect(port, 'localhost', () => resolve(true)).once('error', () => resolve(false));
      socket.unref();
      socket.once('close', () => socket.destroy());
    });
    if (open) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`nada escucha en el puerto ${port}`);
}

const run = (command, args, options) =>
  new Promise((resolve) => {
    const child = spawn(command, args, { ...options, shell: process.platform === 'win32' });
    let out = '';
    child.stdout.on('data', (data) => (out += data));
    child.stderr.on('data', (data) => (out += data));
    child.on('close', (status) => resolve({ status, out: out.replace(/\x1b\[[0-9;]*m/g, '') }));
  });

/**
 * Ejecuta `project` de la configuración de Playwright de `app` en `count` partes. `dist`: la app construida contra los mocks con
 * estado. Devuelve `{ passed, failed, out }`; `failed`, los títulos («módulo/página › caso»). `prepare(dir)`: qué
 * cambiar en la copia de cada parte antes de ejecutarla. `serve(dir, ports)`: `{ args, env }` con que Node sirve la app; sin él,
 * es una SPA y basta con sus archivos.
 */
export async function runShards(app, { dist, count = 4, project = 'acceptance', args = [], env = {}, prepare = () => {}, serve = (dir, { app: port }) => ({ args: [SERVE, path.join(dir, 'dist'), String(port)] }) }) {
  const root = path.join(app, '.shards');
  fs.rmSync(root, { recursive: true, force: true });
  const servers = [];
  try {
    const results = await Promise.all(
      Array.from({ length: count }, async (_, i) => {
        const dir = path.join(root, String(i + 1));
        const [appPort, mocksPort] = [await freePort(), await freePort()];
        fs.mkdirSync(dir, { recursive: true });
        fs.cpSync(dist, path.join(dir, 'dist'), { recursive: true });
        for (const part of ['accept', 'src']) fs.cpSync(path.join(app, part), path.join(dir, part), { recursive: true });
        for (const file of [...files(path.join(dir, 'dist')), ...files(path.join(dir, 'accept'))].filter((f) => /\.(js|mjs|ts|html|json)$/.test(f))) {
          const text = fs.readFileSync(file, 'utf8');
          const moved = movePorts(text, { app: appPort, mocks: mocksPort });
          if (moved !== text) fs.writeFileSync(file, moved);
        }
        prepare(dir);
        // La configuración del proyecto, con la dirección de esta parte y sin sus servidores: ya están arriba.
        const config = fs.readFileSync(path.join(app, 'playwright.config.ts'), 'utf8');
        fs.writeFileSync(
          path.join(dir, 'playwright.config.ts'),
          `${movePorts(config.replace('export default defineConfig(', 'const base = defineConfig('), { app: appPort, mocks: mocksPort })}\nexport default { ...base, webServer: undefined, outputDir: './results' };\n`
        );
        servers.push(spawn(process.execPath, [path.join(dir, 'accept', 'mock-server.mjs'), String(mocksPort)], { stdio: 'ignore' }));
        const own = serve(dir, { app: appPort, mocks: mocksPort });
        servers.push(spawn(process.execPath, own.args, { stdio: 'ignore', env: { ...process.env, ...own.env } }));
        await Promise.all([listening(appPort), listening(mocksPort)]);
        const configFile = path.relative(app, path.join(dir, 'playwright.config.ts')).split(path.sep).join('/');
        const result = await run('npx', ['playwright', 'test', '-c', configFile, '--project', project, `--shard=${i + 1}/${count}`, ...args], { cwd: app, env: { ...process.env, CI: '1', ...env } });
        return result;
      })
    );
    const out = results.map((r) => r.out).join('\n');
    const failed = [...new Set(out.split('\n').filter((line) => line.includes('✘')).map((line) => line.split(' › ').slice(-2).join(' › ').replace(/\s*\(\d[^)]*\)\s*$/, '').trim()))];
    const passed = [...out.matchAll(/^\s*(\d+) passed/gm)].reduce((n, [, x]) => n + Number(x), 0);
    // Una parte que cae sin casos fallidos (no compila, no arranca) no puede pasar por buena.
    const broken = results.find((r) => r.status !== 0 && !r.out.includes('✘'));
    if (broken) throw new Error(`una parte de «${project}» no llegó a ejecutarse:\n${broken.out.slice(-3000)}`);
    return { passed, failed, out };
  } finally {
    for (const server of servers) server.kill();
    // En Windows algo puede tener aún un archivo abierto: lo medido no se pierde por no poder borrar la copia.
    try {
      fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    } catch (error) {
      console.warn(`no se pudo borrar ${root}: ${error.code}`);
    }
  }
}
