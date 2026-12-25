// Abre el visor (`specs/<app>/.preview/index.html`) en Chromium y comprueba que cada vista se pinta: sin errores de
// script, con contenido, con sus imágenes cargadas y sin rótulos que se pisen sobre un frame. Lo usa react-check
// (con el Playwright del proyecto generado), así que entra en las redes.
//
//   node viewer-check.cjs <node_modules con playwright> <index.html>
const path = require('node:path');
const [, , modules, html] = process.argv;
const { chromium } = require(path.join(modules, 'playwright'));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  const url = `file:///${html.replace(/\\/g, '/').replace(/^\//, '')}`;
  await page.goto(url);
  const routes = await page.evaluate(() => Array.from(document.querySelectorAll('[data-route]')).map((el) => el.getAttribute('data-route')));
  const problems = [];
  for (const route of routes) {
    await page.goto(`${url}${route}`);
    await page.waitForFunction(() => Array.from(document.images).every((image) => image.complete), undefined, { timeout: 15000 }).catch(() => undefined);
    const found = await page.evaluate((hash) => {
      const view = Array.from(document.querySelectorAll('[data-route]')).find((el) => el.getAttribute('data-route') === hash);
      const out = [];
      if (!view || view.hidden) return ['no se muestra'];
      if (view.innerText.trim().length < 40) out.push('sale vacía');
      for (const image of view.querySelectorAll('img')) if (image.complete && image.naturalWidth === 0) out.push(`imagen rota: ${image.getAttribute('src')}`);
      // Rótulos de un mismo frame que se pisan: no se pueden leer.
      for (const shot of view.querySelectorAll('.fp-shot')) {
        const labels = Array.from(shot.querySelectorAll('.fp-l > span, .fp-l > b'))
          .map((el) => ({ text: el.textContent.trim(), r: el.getBoundingClientRect() }))
          .filter((l) => l.r.width > 0 && l.r.height > 0);
        for (let i = 0; i < labels.length; i++) {
          for (let j = i + 1; j < labels.length; j++) {
            const a = labels[i].r;
            const b = labels[j].r;
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (w > 0 && h > 0 && w * h > 0.6 * Math.min(a.width * a.height, b.width * b.height)) out.push(`rótulos que se pisan: «${labels[i].text.slice(0, 40)}» y «${labels[j].text.slice(0, 40)}»`);
          }
        }
      }
      return out;
    }, route);
    for (const problem of found) problems.push(`${route}: ${problem}`);
  }
  await browser.close();
  for (const error of errors) problems.push(`error de script: ${error}`);
  if (problems.length) {
    console.error(problems.slice(0, 20).join('\n'));
    process.exit(1);
  }
  console.log(`visor: ${routes.length} vistas sin errores`);
})();
