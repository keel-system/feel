// Sonda del servidor de una app generada y compilada (npm run build): abre `store` (sesión con token) y `shell-edge` (sesión en
// cookies del backend) contra un backend propio que controla la caducidad, da cada renovación una sola vez y se puede caer.
// Comprueba guardas, proxy, renovación, aislamiento entre peticiones simultáneas y, en Chromium, hidratación, idioma, tema
// y salida. Lo que se lee sale de los ejemplos de los contratos (accept/mocks.gen.json) y cada visitante recibe una ficha con su
// nombre: así se ve si lo leído para uno acaba en la página de otro. Tarda unos segundos.
// Uso: node scripts/server-check.mjs <store-astro> <shell-edge-astro> [<otro proyecto con @playwright/test>]
import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createMockState, mockRespond } from '@feel-system/feel-core/gen';

const [storeDir, shellDir, playwrightDir = storeDir] = process.argv.slice(2).map((dir) => path.resolve(dir));
if (!storeDir || !shellDir) {
  console.error('uso: node scripts/server-check.mjs <store-astro> <shell-edge-astro>');
  process.exit(2);
}
const playwright = createRequire(path.join(playwrightDir, 'package.json'));
let fails = 0;
const ok = (name, cond, extra = '') => {
  if (!cond) fails++;
  console.log(cond ? '  ok ' : 'FALLO', name, cond ? '' : extra);
};
// Backend: tokens de vida controlada; cada refresh vale una vez.
const examples = (dir) => ({ ...createMockState(JSON.parse(fs.readFileSync(path.join(dir, 'accept/mocks.gen.json'), 'utf8'))), auth: null });
const mocks = { store: examples(storeDir), shell: examples(shellDir) };
const st = { valid: new Map(), down: false, answer: null, refreshes: 0, seen: [], cookie: false, n: 0 };
const user = (roles) => ({ id: 'u1', fullName: 'Ada <"\'>', roles, permissions: ['catalog:write'] });
const back = http.createServer(async (q, r) => {
  let b = '';
  for await (const c of q) b += c;
  st.seen.push({ m: q.method, u: q.url, h: q.headers, b });
  if (st.down) {
    r.destroy();
    return;
  }
  const tok = st.cookie ? /sid=([^;]+)/.exec(q.headers.cookie ?? '')?.[1] : q.headers.authorization?.slice(7);
  const s = st.valid.get(tok);
  const send = (c, o, h = {}) => {
    r.writeHead(c, { 'content-type': 'application/json', ...h });
    r.end(o === null ? undefined : JSON.stringify(o));
  };
  const issue = (roles) => {
    const t = 't' + ++st.n;
    st.valid.set(t, { roles, live: true });
    return st.cookie
      ? [{ ok: true }, { 'set-cookie': [`sid=${t}; Domain=api.example.com; Path=/auth; HttpOnly; Secure; SameSite=None`] }]
      : [{ accessToken: t, expiresIn: 60 }];
  };
  if (q.url === '/auth/login') {
    const x = JSON.parse(b);
    if (x.password === 'bad') return send(401, { message: 'no' });
    const [o, h] = issue(x.email.startsWith('admin') ? ['admin'] : []);
    return send(200, o, h);
  }
  if (q.url === '/auth/refresh') {
    st.refreshes++;
    if (!s || s.used) return send(401, null);
    s.used = true;
    await new Promise((z) => setTimeout(z, 40));
    const [o, h] = issue(s.roles);
    return send(200, o, h);
  }
  if (q.url === '/auth/logout') {
    st.valid.delete(tok);
    r.writeHead(204);
    return r.end();
  }
  if (q.url === '/me') return s?.live ? send(200, user(s.roles)) : send(401, null);
  if (!s?.live && q.url.startsWith('/private')) return send(401, null);
  const { pathname, searchParams } = new URL(q.url, 'http://back');
  if (pathname.startsWith('/events/')) {
    r.writeHead(200, { 'content-type': 'text/event-stream' });
    return r.end('retry: 60000\n\n');
  }
  const forced = q.method === 'GET' ? st.answer?.(pathname) : null;
  if (forced) return send(forced, { title: 'forzado' });
  const example = q.method === 'GET' ? mockRespond(st.cookie ? mocks.shell : mocks.store, { method: 'GET', pathname, query: Object.fromEntries(searchParams), body: null }) : null;
  if (example?.status !== 200) return send(200, { url: q.url, method: q.method });
  // La ficha de un producto lleva el nombre de quien la pide, con un cierre de script dentro.
  send(200, /^\/products\/[^/]+$/.test(pathname) ? { ...example.body, name: `ficha-${tok ?? 'anonima'}-fin</script><b>` } : example.body);
});
await new Promise((z) => back.listen(4590, z));
const kids = [];
const boot = (cwd, port) => {
  const k = spawn('node', ['dist/server/entry.mjs'], {
    cwd,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', API_URL: 'http://127.0.0.1:4590' }
  });
  k.stderr.on('data', () => {});
  kids.push(k);
};
boot(storeDir, 4591);
boot(shellDir, 4592);
const wait = async (u) => {
  for (let i = 0; i < 80; i++) {
    try {
      await fetch(u);
      return;
    } catch {
      await new Promise((z) => setTimeout(z, 100));
    }
  }
  throw new Error('no arranca ' + u);
};
const cookieOf = (r) =>
  r.headers
    .getSetCookie()
    .map((l) => l.split(';')[0])
    .filter((p) => !p.endsWith('='))
    .join('; ');
const get = (u, cookie = '', h = {}) => fetch(u, { redirect: 'manual', headers: { ...(cookie ? { cookie } : {}), ...h } });
const login = (A, email, h = {}) =>
  fetch(A + '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...h },
    body: JSON.stringify({ email, password: 'x' })
  });
try {
  const A = 'http://127.0.0.1:4591',
    C = 'http://127.0.0.1:4592';
  await Promise.all([wait(A), wait(C)]);
  console.log('— store (token)');
  let r = await get(A + '/admin?x=1');
  ok(
    'anónimo → login con vuelta',
    r.status === 302 && r.headers.get('location') === '/auth/login?redirect=%2Fadmin%3Fx%3D1',
    r.status + ' ' + r.headers.get('location')
  );
  r = await login(A, 'admin@x');
  let t = await r.text();
  const line = r.headers.getSetCookie()[0] ?? '';
  ok('login sin token en el cuerpo', r.status === 200 && !/t1|accessToken/.test(t) && /expiresIn/.test(t), t);
  ok('cookie HttpOnly, Lax, sin Secure en http', /HttpOnly; SameSite=Lax$/.test(line), line);
  const admin = cookieOf(r);
  r = await login(A, 'admin@x', { 'x-forwarded-proto': 'https' });
  ok('Secure detrás de https', /; Secure$/.test(r.headers.getSetCookie()[0]));
  r = await fetch(A + '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    body: '{"email":"a","password":"bad"}'
  });
  ok(
    'login malo: 401 con su cuerpo y sin cookies',
    r.status === 401 && (await r.text()).includes('no') && !r.headers.getSetCookie().length
  );
  r = await get(A + '/admin', admin);
  t = await r.text();
  ok('admin ve /admin', r.status === 200 && t.includes('data-feel-layout="admin/admin-shell"'), r.status);
  ok('usuario escapado en data-user', t.includes('data-user="') && !t.includes('Ada <"'));
  ok('nadie más lo cachea', r.headers.get('cache-control') === 'private, no-cache');
  ok('el token no está en el HTML', !/\bt1\b/.test(t));
  const guest = cookieOf(await login(A, 'user@x'));
  r = await get(A + '/admin', guest);
  ok('sin rol → prohibido', r.status === 302 && r.headers.get('location') === '/auth/forbidden');
  for (const [h, want] of [
    [{ 'sec-fetch-site': 'cross-site' }, 403],
    [{ origin: 'https://evil.test' }, 403],
    [{}, 403],
    [{ 'sec-fetch-site': 'same-origin' }, 200]
  ]) {
    r = await fetch(A + '/api/products', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: '{}' });
    ok('POST ' + JSON.stringify(h) + ' → ' + want, r.status === want, r.status);
  }
  r = await fetch(A + '/api/upload', {
    method: 'POST',
    headers: { 'sec-fetch-site': 'same-origin' },
    body: (() => {
      const f = new FormData();
      f.append('file', new Blob(['x']), 'a.txt');
      return f;
    })()
  });
  ok('multipart pasa', r.status === 200, r.status);
  st.seen.length = 0;
  r = await get(A + '/api/items/a%2Fb%20c?q=1&q=2', admin, { 'idempotency-key': 'k' });
  ok('ruta cruda y query', st.seen[0].u === '/items/a%2Fb%20c?q=1&q=2', st.seen[0].u);
  ok(
    'no filtra la cookie; pasa la cabecera del contrato',
    !st.seen[0].h.cookie && st.seen[0].h['idempotency-key'] === 'k' && /^Bearer t/.test(st.seen[0].h.authorization)
  );
  st.seen.length = 0;
  r = await get(A + '/api/../auth/x');
  const raw = st.seen[0]?.u;
  ok('.. no sale de /api', raw === undefined, raw);
  // caducidad
  const kill = (c) => {
    const tk = /session=([^;]+)/.exec(c)[1];
    st.valid.get(tk).live = false;
  };
  kill(admin);
  st.refreshes = 0;
  let rs = await Promise.all(Array.from({ length: 8 }, () => get(A + '/api/private/x', admin)));
  ok(
    '8 peticiones caducadas: todas 200 con una renovación',
    rs.every((x) => x.status === 200) && st.refreshes === 1,
    rs.map((x) => x.status) + ' ' + st.refreshes
  );
  const admin2 = cookieOf(rs[0]);
  ok('la renovada llega al navegador', /store\.session=t/.test(admin2) && admin2 !== admin);
  kill(admin2);
  r = await get(A + '/admin', admin2);
  ok('página con sesión caducada: renueva y pinta', r.status === 200 && /store\.session=t/.test(cookieOf(r)), r.status);
  r = await get(A + '/api/private/x', 'store.session=zzz');
  ok('sesión inválida: 401 y se borra', r.status === 401 && /Max-Age=0/.test(r.headers.getSetCookie()[0]));
  r = await get(A + '/admin', 'store.session=zzz');
  ok('página con sesión inválida → login y se borra', r.status === 302 && /Max-Age=0/.test(r.headers.getSetCookie()[0] ?? ''));
  const live = cookieOf(await login(A, 'admin@x'));
  st.down = true;
  r = await get(A + '/admin', live);
  t = await r.text();
  ok(
    'backend caído en página privada: 500 y conserva la sesión',
    r.status === 500 && !r.headers.getSetCookie().length && t.includes('data-feel-layout'),
    r.status + t.slice(0, 80)
  );
  r = await get(A + '/catalog', live);
  ok('backend caído en página pública: 200', r.status === 200);
  r = await get(A + '/api/products');
  ok('proxy sin backend: 502', r.status === 502, r.status);
  st.down = false;
  r = await fetch(A + '/api/auth/logout', { method: 'POST', headers: { cookie: live, 'sec-fetch-site': 'same-origin' } });
  ok('logout 204 y borra', r.status === 204 && /Max-Age=0/.test(r.headers.getSetCookie()[0]));
  // rutas
  r = await get(A + '/no-existe');
  t = await r.text();
  ok('404', r.status === 404 && /data-user/.test(t), r.status);
  r = await get(A + '/products');
  ok('redirect antiguo', r.status === 302 && r.headers.get('location') === '/catalog', r.status);
  r = await get(A + '/catalog/preview/p-1');
  ok('modal con ruta', r.status === 200);
  r = await get(A + '/catalog/p-1/reviews');
  ok('pestaña con ruta', r.status === 200);
  r = await get(A + '/', '', { 'accept-language': 'fr;q=0.9, en-GB;q=0.8, es;q=0.1' });
  t = await r.text();
  ok(
    'idioma por Accept-Language',
    /<html lang="en"/.test(t) && /<title>Welcome · Store<\/title>/.test(t),
    t.match(/<title>.*?<\/title>/)?.[0]
  );
  // aislamiento
  const c1 = cookieOf(await login(A, 'admin@x'));
  const bad = { language: 0, menu: 0, user: 0, features: 0 };
  await Promise.all(
    Array.from({ length: 300 }, async (_, i) => {
      const en = i % 2 === 1,
        inn = i % 4 > 1,
        flag = i % 3 === 0;
      const h = await (
        await get(
          A + '/',
          ['store.locale=' + (en ? 'en' : 'es'), inn ? c1 : '', flag ? 'store.features=new-checkout' : '']
            .filter(Boolean)
            .join('; ')
        )
      ).text();
      if (h.includes('>Welcome</h1>') !== en || h.includes('>Bienvenido</h1>') === en) bad.language++;
      if (/href="\/admin"/.test(h) !== inn) bad.menu++;
      if ((/data-user="([^"]*)"/.exec(h)?.[1] !== 'null') !== inn) bad.user++;
      if (/data-features="([^"]*)"/.exec(h)?.[1] !== (flag ? 'new-checkout' : 'reviews')) bad.features++;
    })
  );
  ok(
    '300 peticiones mezcladas (idioma, sesión, flags) sin cruces',
    Object.values(bad).every((n) => n === 0),
    JSON.stringify(bad)
  );
  // lo leído
  r = await get(A + '/catalog');
  t = await r.text();
  const first = mocks.store.collections.get('/products')?.rows[0]?.name;
  ok('la lista llega en el HTML', Boolean(first) && t.replace(/<script[\s\S]*?<\/script>/g, '').includes(first), first);
  const owners = await Promise.all([1, 2, 3].map(async () => cookieOf(await login(A, 'admin@x'))));
  const crossed = [];
  await Promise.all(
    Array.from({ length: 150 }, async (_, i) => {
      const own = /session=([^;]+)/.exec(owners[i % 3])[1];
      const h = await (await get(A + '/admin/products/p-1/edit', owners[i % 3])).text();
      const names = new Set([...h.matchAll(/ficha-(\w+)-fin/g)].map((m) => m[1]));
      if (names.size !== 1 || !names.has(own)) crossed.push([own, ...names].join('/'));
      if (h.includes('</script><b>')) crossed.push('sin escapar');
      if (!new RegExp(`<title>[^<]*ficha-${own}-fin`).test(h)) crossed.push('título');
    })
  );
  ok('150 fichas simultáneas: cada visitante, la suya, también en el título y escapada', !crossed.length, crossed.slice(0, 5).join(' '));
  st.answer = (p) => (p === '/products' ? 403 : null);
  r = await get(A + '/catalog');
  ok('403 al leer → la página de prohibido', r.status === 302 && r.headers.get('location') === '/auth/forbidden', r.status);
  r = await get(A + '/');
  const island = (h) => /<astro-island[^>]*component-export="HighlightsBlock"/.test(h);
  const calm = island(await r.text());
  st.answer = (p) => (p === '/stats' ? 500 : null);
  r = await get(A + '/');
  ok('una lectura fallida no tumba la página: su bloque se hidrata para reintentar', r.status === 200 && !calm && island(await r.text()), calm);
  st.answer = null;
  console.log('— shell-edge (cookie, flag, notFound)');
  st.cookie = true;
  r = await login(C, 'admin@x');
  const lines = r.headers.getSetCookie();
  ok(
    'cookies del backend adoptadas',
    lines.some((l) => /^sid=t\d+; Path=\/; HttpOnly$/.test(l)) && lines.some((l) => /^shell-edge\.session=1/.test(l)),
    lines.join(' | ')
  );
  const cc = cookieOf(r);
  r = await get(C + '/admin/reports', cc);
  ok(
    'flag apagada → 404 con la página del diseño',
    r.status === 404 && (await r.text()).includes('data-feel-layout="app/focus"'),
    r.status
  );
  r = await get(C + '/admin/reports', cc + '; shell-edge.features=beta-reports');
  ok('flag encendida por cookie', r.status === 200, r.status + ' ' + r.headers.get('location'));
  st.seen.length = 0;
  await get(C + '/api/private/x', cc + '; shell-edge.features=beta-reports');
  ok('al backend, solo sus cookies', /^sid=t\d+$/.test(st.seen[0].h.cookie), st.seen[0].h.cookie);
  st.valid.get(/sid=([^;]+)/.exec(cc)[1]).live = false;
  st.refreshes = 0;
  rs = await Promise.all([1, 2, 3].map(() => get(C + '/api/private/x', cc)));
  ok(
    'renueva por cookie, una vez',
    rs.every((x) => x.status === 200) && st.refreshes === 1 && /sid=t/.test(cookieOf(rs[0])),
    rs.map((x) => x.status) + ' ' + st.refreshes
  );
  st.cookie = false;
  const { chromium } = playwright('@playwright/test');
  console.log('— navegador');
  const b = await chromium.launch();
  const ctx = await b.newContext({ locale: 'es' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  const lr = await ctx.request.post(A + '/api/auth/login', {
    data: { email: 'admin@x', password: 'x' },
    headers: { 'sec-fetch-site': 'same-origin' }
  });
  ok('login desde el contexto', lr.ok());
  for (const p of ['/', '/catalog', '/admin', '/auth/login', '/cart']) {
    await page.goto(A + p, { waitUntil: 'networkidle' });
  }
  ok('sin errores de consola ni de hidratación', !errs.length, errs.join('\n'));
  await page.evaluate(() => localStorage.setItem('store.ui', JSON.stringify({ state: { theme: 'dark' } })));
  await page.reload();
  ok('tema antes de pintar', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'store-dark');
  await page.goto(A + '/', { waitUntil: 'networkidle' });
  await page.getByRole('combobox').selectOption('en');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  ok('cambia de idioma', (await page.getByRole('heading', { level: 1 }).innerText()) === 'Welcome');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/auth\/login/);
  ok(
    'salir',
    (await ctx.cookies()).every((c) => c.name !== 'store.session') &&
      (await page.getByRole('button', { name: 'Sign out' }).count()) === 0
  );
  ok('sin errores al final', !errs.length, errs.join('\n'));
  await b.close();
} catch (e) {
  fails++;
  console.log('ERROR', e);
} finally {
  kids.forEach((k) => k.kill());
  back.close();
  back.closeAllConnections();
  console.log(fails ? `${fails} fallos` : 'todo bien');
  process.exitCode = fails ? 1 : 0;
}
