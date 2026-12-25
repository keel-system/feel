import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import pc from 'picocolors';
import { requireWorkspace } from '../lib/assets.js';
import { listApps, loadApp, resolveAppDir, sectionActions, walkSections } from '../lib/app.js';
import { fetchFigma, figmaToken } from '../lib/figma-api.js';
import { figmaDataIssues } from '../lib/figma-data.js';
import { figmaTextIssues } from '../lib/figma-texts.js';
import { parseFigmaUrl } from '../lib/figma.js';
import { extraFrameRequests } from '../lib/preview-frames.js';
import { appSummary, figmaLayoutIssues, layoutOf, renderPreview, renderProjectIndex } from '../lib/preview.js';
import { designFingerprint, readPlans } from '../lib/plans.js';
import { validateApp } from '../lib/validate-app.js';
import { approvalStatus } from '../gen/approval.js';
import { appBlueprint } from '../gen/blueprint.js';
import { buildAppModel } from '../gen/model.js';

export const PREVIEW_DIR = '.preview';
const STYLESHEETS = ['feel.css', 'themes.css'];

/**
 * Las hojas compiladas de @feel-system/ui: primero las del workspace (su node_modules), después
 * las que vea esta CLI. null si el paquete no está instalado o no se ha compilado.
 */
function findUiStylesheets(root) {
  for (const from of [path.join(root, 'package.json'), import.meta.url]) {
    try {
      const require = createRequire(from);
      const files = STYLESHEETS.map((name) => require.resolve(`@feel-system/ui/${name}`));
      if (files.every((f) => fs.existsSync(f))) return files;
    } catch {
      // siguiente candidato
    }
  }
  return null;
}

/**
 * Qué pedir a Figma, por archivo: el frame de cada página (se renderiza), el del layout de cada página
 * (sus capas dicen qué es layout en el frame de la página) y los nodos de regiones, secciones y acciones
 * (solo se miden, para dibujarlos sobre el frame).
 */
export function figmaRequests(model) {
  const byFile = new Map();
  const add = (list, url) => {
    const ref = parseFigmaUrl(url);
    if (!ref.nodeId) return;
    const entry = byFile.get(ref.fileKey) ?? byFile.set(ref.fileKey, { fileKey: ref.fileKey, frames: new Set(), measure: new Set(), nodes: new Set() }).get(ref.fileKey);
    entry[list].add(ref.nodeId);
  };
  for (const module of model.modules) {
    for (const page of module.pages) {
      if (!parseFigmaUrl(page.data?.reference?.figma).nodeId) continue;
      add('frames', page.data.reference.figma);
      const layout = layoutOf(model, module, page);
      add('measure', layout?.data?.reference?.figma);
      for (const region of layout?.data?.regions ?? []) {
        add('nodes', region.reference?.figma);
        for (const action of region.actions ?? []) add('nodes', action.reference?.figma);
      }
      walkSections(page.data, (section) => {
        add('nodes', section.reference?.figma);
        for (const { action } of sectionActions(section)) add('nodes', action.reference?.figma);
      });
      // El nodo de cada modal, para saber si es su panel o la pantalla con él abierto (CHK-FIGMA-MODAL).
      for (const modal of page.data.modals ?? []) add('nodes', modal.reference?.figma);
      // Y todo lo que el diseño dibuja aparte de ese frame (modales, otros anchos, pestañas, estados): se renderiza.
      for (const { fileKey, list, nodeId } of extraFrameRequests([{ data: page.data, layout: layout?.data }])) {
        const entry = byFile.get(fileKey) ?? byFile.set(fileKey, { fileKey, frames: new Set(), measure: new Set(), nodes: new Set() }).get(fileKey);
        entry[list].add(nodeId);
      }
    }
  }
  return [...byFile.values()].map((r) => ({ fileKey: r.fileKey, frames: [...r.frames], measure: [...r.measure], nodes: [...r.nodes] }));
}

function openInBrowser(file) {
  const [cmd, args] =
    process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '""', file]]
      : [process.platform === 'darwin' ? 'open' : 'xdg-open', [file]];
  spawn(cmd, args, { detached: true, stdio: 'ignore', windowsVerbatimArguments: process.platform === 'win32' }).unref();
}

const previewIndex = (root, name) => path.join(root, 'specs', name, PREVIEW_DIR, 'index.html');
const projectIndex = (root) => path.join(root, 'specs', PREVIEW_DIR, 'index.html');

/** Miniatura de una app para el índice: el render de Figma de su home (o de otra página), si se leyó. */
function thumbOf(model, outDir) {
  const home = model.manifest.data?.routing?.home;
  const pages = model.modules.flatMap((m) => m.pages.map((p) => ({ ref: `${m.name}/${p.name}`, page: p })));
  pages.sort((a, b) => (b.ref === home) - (a.ref === home));
  for (const { page } of pages) {
    const { fileKey, nodeId } = parseFigmaUrl(page.data?.reference?.figma);
    const file = fileKey && nodeId ? `figma/${fileKey}_${nodeId}.png` : null;
    if (file && fs.existsSync(path.join(outDir, file))) return `../${model.name}/${PREVIEW_DIR}/${file}`;
  }
  return null;
}

/**
 * El plano de la app y los planes de sus generadores. Un diseño a medias puede no poderse modelar: el visor sale
 * igual, sin plano, y dice por qué.
 */
function projectOf(root, model) {
  try {
    const app = buildAppModel({ root, appDir: model.dir });
    const plans = readPlans(model.dir, designFingerprint({ root, appDir: model.dir, services: app.services }));
    const blueprint = appBlueprint(app);
    return { blueprint, plans, approval: approvalStatus(model.dir, blueprint) };
  } catch (error) {
    return { blueprintProblem: error.message };
  }
}

/**
 * Pinta UNA app como sitio estático en specs/<app>/.preview/ (o `out`): el mapa de la app y, por página, su
 * jerarquía sobre el frame de Figma o una maqueta. `apps` son las demás apps del workspace con preview, para
 * el selector de la barra superior. Devuelve el resumen de la app para el índice del proyecto.
 */
async function buildPreview(root, appDir, { out, token = null, apps = null } = {}) {
  const model = loadApp(appDir);
  if (!model.manifest.data) throw new Error(`${model.manifest.file}: ${model.manifest.error}`);
  const report = validateApp(model, { root });

  const outDir = out ? path.resolve(root, out) : path.join(model.dir, PREVIEW_DIR);
  // Solo se borra lo que el preview escribe: --out puede apuntar a una carpeta con otras cosas.
  fs.rmSync(path.join(outDir, 'refs'), { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  // Es un artefacto derivado: dentro de specs/ no se versiona.
  if (!out) fs.writeFileSync(path.join(outDir, '.gitignore'), '*\n');

  const stylesheets = findUiStylesheets(root);
  if (stylesheets) {
    for (const file of stylesheets) fs.copyFileSync(file, path.join(outDir, path.basename(file)));
  } else {
    console.log(pc.yellow('! No encuentro @feel-system/ui compilado (npm i @feel-system/ui): el preview sale sin sus estilos.'));
  }

  // Con token, los frames se leen de la API de Figma y se guardan (con caché) en figma/.
  let figma = null;
  if (token) {
    const requests = figmaRequests(model);
    if (requests.length === 0) {
      console.log(pc.yellow(`! ${model.name}: ninguna página tiene reference.figma con node-id, no hay frames que leer de Figma.`));
    } else {
      figma = await fetchFigma(requests, { token, cacheDir: path.join(outDir, 'figma'), api: process.env.FIGMA_API_URL || undefined });
      for (const warning of figma.warnings) console.log(pc.yellow(`! ${warning}`));
      // Los textos del spec contra los de su nodo: una nota puesta como contenido o una errata corregida sin decirlo.
      const texts = figmaTextIssues(model, (fileKey, nodeId) => figma.nodes.get(`${fileKey}/${nodeId}`)?.texts ?? null);
      // Y el layout sobre los frames: regiones sin capa, secciones que envuelven una región.
      // Y los datos de ejemplo contra lo que el frame dibuja. Un diseño a medias puede no poderse modelar aún: sin ellos.
      let data = [];
      try {
        data = figmaDataIssues(
          buildAppModel({ root, appDir: model.dir }),
          (fileKey, nodeId) => figma.nodes.get(`${fileKey}/${nodeId}`)?.texts ?? null,
          (fileKey, nodeId) => figma.nodes.get(`${fileKey}/${nodeId}`)?.paths ?? null
        );
      } catch {
        data = [];
      }
      const layout = figmaLayoutIssues(model, figma);
      // Un modal que cita la pantalla entera ya tiene su aviso: sus «textos de más» son los de la página de detrás.
      const screens = new Set(layout.filter((issue) => issue.id === 'CHK-FIGMA-MODAL').map((issue) => `${issue.file}|${issue.message.split(':')[0]}`));
      data = data.filter((issue) => !screens.has(`${issue.file}|${issue.message.split(':')[0]}`));
      for (const issue of [...texts, ...data, ...layout]) {
        report.warnings.push({ ...issue, file: path.relative(root, issue.file).split(path.sep).join('/') });
        console.log(pc.yellow(`! [${issue.id}] ${path.relative(root, issue.file).split(path.sep).join('/')}: ${issue.message}`));
      }
    }
  }

  // Las capturas de referencia se copian a refs/, con la misma ruta que tienen bajo la app.
  let images = 0;
  const imageUrl = (yamlFile, image) => {
    if (!image) return null;
    const source = path.resolve(path.dirname(yamlFile), image);
    if (!fs.existsSync(source)) return null;
    const relative = path.relative(model.dir, source).split(path.sep).join('/');
    const published = relative.startsWith('..') ? `refs/${path.basename(source)}` : `refs/${relative}`;
    const dest = path.join(outDir, ...published.split('/'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(source, dest);
    images++;
    return published;
  };

  const project = projectOf(root, model);
  const html = renderPreview(model, { report, root, stylesheets: stylesheets ? STYLESHEETS : [], imageUrl, figma, apps, ...project });
  const index = path.join(outDir, 'index.html');
  fs.writeFileSync(index, html);

  for (const plan of project.plans ?? []) {
    if (plan.stale) console.log(pc.yellow(`! El plan de ${plan.generator} es de antes de los últimos cambios del diseño: repítelo con ${plan.generator} plan ${model.name}.`));
  }

  const pages = model.modules.reduce((n, m) => n + m.pages.length, 0);
  const relative = path.relative(root, index).split(path.sep).join('/');
  const frames = figma ? `, ${[...figma.frames.values()].filter((f) => f.image).length} frame(s) de Figma` : '';
  console.log(`  ${pc.green('+')} ${relative} ${pc.dim(`(${pages} página(s), ${images} captura(s)${frames})`)}`);
  if (report.errors.length) console.log(pc.yellow(`! ${model.name} tiene ${report.errors.length} error(es) de validación: se marcan en cada página.`));
  return { index, relative, summary: appSummary(model, { report, thumb: out ? null : thumbOf(model, outDir) }) };
}

/**
 * `feel preview [app]`: pinta una app. Con `--all`, todas las del workspace y un índice del proyecto en
 * specs/.preview/index.html; cada preview lleva un selector para saltar a las demás.
 */
export async function preview(target, { out, open = false, figma: withFigma = false, all = false } = {}) {
  const root = requireWorkspace();
  const names = listApps(root);

  if (!all) {
    const appDir = resolveAppDir(root, target, { how: 'feel preview <app>, o todas con feel preview --all' });
    const token = withFigma ? figmaToken(root, '--figma') : null;
    const name = path.basename(appDir);
    // El selector solo lista las apps que ya tienen preview: así no hay enlaces rotos.
    const others = names.filter((n) => n !== name && fs.existsSync(previewIndex(root, n)));
    const apps = !out && others.length ? { current: name, others, project: fs.existsSync(projectIndex(root)) } : null;
    const { index, relative } = await buildPreview(root, appDir, { out, token, apps });
    console.log(pc.green(`✔ Preview de ${name} listo: abre ${relative} en el navegador.`));
    if (open) openInBrowser(index);
    return;
  }

  if (target) throw new Error('--all pinta todas las apps: no le pases una app.');
  if (out) throw new Error('--all escribe cada preview en specs/<app>/.preview: no admite --out.');
  if (names.length === 0) throw new Error('No hay ninguna app en specs/. Crea una con `feel new <app>`.');
  const token = withFigma ? figmaToken(root, '--figma') : null;
  const summaries = [];
  for (const name of names) {
    const apps = names.length > 1 ? { current: name, others: names.filter((n) => n !== name), project: true } : { current: name, others: [], project: true };
    const { summary } = await buildPreview(root, path.join(root, 'specs', name), { token, apps });
    summaries.push(summary);
  }

  const index = projectIndex(root);
  fs.mkdirSync(path.dirname(index), { recursive: true });
  fs.writeFileSync(path.join(path.dirname(index), '.gitignore'), '*\n');
  // Las hojas de @feel-system/ui ya están junto a cada app: el índice usa las de la primera.
  const stylesheets = STYLESHEETS.filter((s) => fs.existsSync(path.join(root, 'specs', names[0], PREVIEW_DIR, s))).map((s) => `../${names[0]}/${PREVIEW_DIR}/${s}`);
  fs.writeFileSync(index, renderProjectIndex(summaries, { stylesheets }));
  const relative = path.relative(root, index).split(path.sep).join('/');
  console.log(`  ${pc.green('+')} ${relative} ${pc.dim(`(${names.length} app(s))`)}`);
  console.log(pc.green(`✔ Preview de ${names.length} app(s) listo: abre ${relative} en el navegador.`));
  if (open) openInBrowser(index);
}
