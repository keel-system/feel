// Lo común de las herramientas que trabajan con sandboxes de la nube (Docker Sandboxes, `sbx --cloud`). Port reducido
// de keel-system/scripts/cloud-runs/lib/sandbox.js: sin toolchains de JDK, .NET ni Go, sin cachés de verdes. Guía:
// CORRIDAS-EN-LA-NUBE.md.
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CLOUD_RUNS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REPO_ROOT = path.resolve(CLOUD_RUNS_DIR, '..', '..');
export const REMOTE_WORKSPACE = '/home/agent/workspace';
export const PROVISION_SCRIPT = 'provision-sandbox.sh';
// El prefijo de todo lo que crean estas herramientas: así no se confunden con los sandboxes de keel-system, que
// viven en la misma cuenta.
export const PREFIX = 'feel';

// Los tamaños que factura la nube (CPU, memoria).
export const SANDBOX_SIZES = {
  micro: { cpus: 1, memory: '2g' },
  small: { cpus: 2, memory: '4g' },
  medium: { cpus: 4, memory: '8g' },
  large: { cpus: 8, memory: '16g' },
  xl: { cpus: 16, memory: '32g' }
};

const EVAL_ROOT = fs.existsSync('D:/') ? 'D:/feel-eval' : path.join(os.homedir(), 'feel-eval');
export const DEFAULT_NET_BATCHES_DIR = path.join(EVAL_ROOT, 'cloud-nets');

// El tar de Windows (bsdtar) entiende rutas C:\…; el de Git Bash las tomaría por un host remoto.
export const TAR = process.platform === 'win32' ? 'C:\\Windows\\System32\\tar.exe' : 'tar';

// ---------------------------------------------------------------- funciones puras

export function parseArgs(argv) {
  const options = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      options._.push(arg);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) options[key] = true;
    else {
      options[key] = next;
      i++;
    }
  }
  return options;
}

export function parseKeyValues(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^([a-zA-Z_]+)=(.*)$/);
    if (match) values[match[1]] = match[2].trim();
  }
  return values;
}

// Un nombre de sandbox válido: minúsculas, cifras y guiones, hasta 63 caracteres.
export function safeName(raw) {
  return raw.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 63).replace(/-+$/, '');
}

/**
 * Un nombre de sandbox que conserva la hora del lote aunque se trunque: `<prefijo>-<cuerpo>-<HHMM>`. Si hay que recortar,
 * lleva un resumen del nombre entero delante de la hora, para que dos redes que solo difieren al final no choquen
 * (medido en keel-system el 2026-12-10).
 */
export function stampedName(prefix, body, stamp) {
  const tail = `-${stamp.slice(-4)}`;
  const full = safeName(`${prefix}-${body}`);
  if (full.length + tail.length <= 63) return `${full}${tail}`;
  const whole = `${prefix}-${body}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const digest = `-${crypto.createHash('sha256').update(whole).digest('hex').slice(0, 6)}`;
  const head = full.slice(0, 63 - tail.length - digest.length).replace(/-+$/, '');
  return `${head}${digest}${tail}`;
}

/** Crea la carpeta de un lote nueva: si ya existe la de ese minuto, `-2`, `-3`… */
export function createBatchDir(parent, name) {
  fs.mkdirSync(parent, { recursive: true });
  for (let n = 1; ; n++) {
    const dir = path.join(parent, n === 1 ? name : `${name}-${n}`);
    try {
      fs.mkdirSync(dir);
      return dir;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
  }
}

export function sizeOf(name) {
  if (!SANDBOX_SIZES[name]) throw new Error(`tamaño desconocido: ${name} (${Object.keys(SANDBOX_SIZES).join(', ')})`);
  return { name, ...SANDBOX_SIZES[name] };
}

export function timestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

export const lastLine = (text) => text.trim().split('\n').at(-1);

export function minutesBetween(start, end) {
  if (!start || !end) return null;
  return Math.round((Date.parse(end) - Date.parse(start)) / 6000) / 10;
}

// ---------------------------------------------------------------- procesos

export function runProcess(command, args, { cwd, quiet = false, prefix = '', input } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, windowsHide: true });
    let output = '';
    const onData = (chunk) => {
      const text = chunk.toString();
      output += text;
      if (!quiet) for (const line of text.split(/\r?\n/)) if (line.trim()) process.stdout.write(`${prefix}${line}\n`);
    };
    // Por la entrada estándar viaja lo que no debe quedar en la línea de comandos (la respuesta de Figma).
    if (input !== undefined) {
      child.stdin.on('error', () => {});
      child.stdin.end(input);
    }
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (err) => resolve({ code: 127, output: String(err) }));
    child.on('close', (code) => resolve({ code, output }));
  });
}

export async function sbxCloud(args, options = {}) {
  const result = await runProcess('sbx', ['--cloud', ...args], options);
  if (result.code !== 0 && !options.allowFailure) {
    throw new Error(`sbx --cloud ${args.slice(0, 2).join(' ')} falló (${result.code}):\n${result.output.trim().split('\n').slice(-5).join('\n')}`);
  }
  return result;
}

export const execInSandbox = (name, script, options) => sbxCloud(['exec', name, 'bash', '-lc', script], options);

// La creación puede agotar la espera del CLI («operation wait budget exceeded») sin dejar sandbox: se reintenta.
export async function createSandbox(name, { size, ttl, onTimeout, template, allowNetwork = [] }, { attempts = 3, pauseMs = 60_000 } = {}) {
  const sizing = template
    ? ['--template', template]
    : ['--cpus', String(size.cpus), '--memory', size.memory, '--platform', 'linux/amd64', 'claude'];
  // La red propia de un sandbox solo se fija al crearlo (con la cuenta en gobierno de Docker, `policy allow --sandbox`
  // se niega; medido el 2026-12-26).
  const network = allowNetwork.flatMap((pattern) => ['--allow-network', pattern]);
  for (let attempt = 1; ; attempt++) {
    const result = await sbxCloud(['create', '--name', name, '--ttl', ttl, '--on-timeout', onTimeout, ...network, ...sizing], { quiet: true, allowFailure: true });
    if (result.code === 0) return result;
    // El CLI guarda su estado en una SQLite local: ocho creaciones a la vez la bloquean («database is locked»,
    // SQLITE_BUSY; medido el 2026-12-17). No llega a la nube: basta esperar unos segundos.
    const locked = /database is locked|SQLITE_BUSY/i.test(result.output);
    const retriable = locked || /wait budget exceeded|timeout|temporarily unavailable/i.test(result.output);
    if (!retriable || attempt >= attempts) {
      throw new Error(`sbx --cloud create falló (${result.code}):\n${result.output.trim().split('\n').slice(-5).join('\n')}`);
    }
    if (!locked) await sbxCloud(['rm', '--force', name], { quiet: true, allowFailure: true });
    await new Promise((resolve) => setTimeout(resolve, locked ? 3000 + Math.random() * 7000 : pauseMs));
  }
}

// Sube archivos de `localDir` por nombre relativo: `sbx cp` falla con las rutas cortas de Windows (ANTONI~1).
export async function uploadFiles(name, localDir, files) {
  for (const [local, remote] of files) {
    await sbxCloud(['cp', local, `${name}:${REMOTE_WORKSPACE}/${remote}`], { cwd: localDir, quiet: true });
  }
}

// Empaqueta en el sandbox y trae a `targetDir` lo que haga `packScript` (que deja /tmp/results.tgz).
export async function downloadPacked(name, packScript, targetDir) {
  await execInSandbox(name, packScript, { quiet: true });
  fs.mkdirSync(targetDir, { recursive: true });
  await sbxCloud(['cp', `${name}:/tmp/results.tgz`, 'results.tgz'], { cwd: targetDir, quiet: true });
  execFileSync(TAR, ['-xzf', 'results.tgz'], { cwd: targetDir });
  fs.rmSync(path.join(targetDir, 'results.tgz'));
}

// Las métricas de recursos y el recuento de muertes por memoria.
export const RESOURCE_STATUS_LINES = `echo "peakMemoryMb=$(awk 'm<$2{m=$2}END{print m}' $W/resources.log 2>/dev/null)"
echo "averageLoad=$(awk '{s+=$3;n++}END{if(n)printf "%.2f",s/n}' $W/resources.log 2>/dev/null)"
echo "oomKills=$(sudo dmesg 2>/dev/null | grep -ci 'killed process')"`;

// ---------------------------------------------------------------- lotes

export function resolveBatchDir(ref, batchesDir, file) {
  if (!ref) throw new Error('falta el lote (su carpeta o su nombre)');
  const candidate = fs.existsSync(ref) ? ref : path.join(batchesDir, ref);
  if (!fs.existsSync(path.join(candidate, file))) throw new Error(`no hay ${file} en ${candidate}`);
  return path.resolve(candidate);
}
export const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
export const writeJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

// ---------------------------------------------------------------- el árbol de trabajo

const git = (args, options = {}) => execFileSync('git', ['-C', REPO_ROOT, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...options });

// Los archivos del árbol de trabajo tal como están en disco: los versionados (también modificados) y los nuevos no
// ignorados. Un arreglo en curso no está commiteado y tiene que viajar.
export function workingTreeFiles() {
  return git(['ls-files', '-co', '--exclude-standard', '-z']).split('\0').filter((file) => file && fs.existsSync(path.join(REPO_ROOT, file)));
}

// Empaqueta el árbol de trabajo en `tgzFile`. Devuelve el commit, si hay cambios sin commitear y la lista de archivos.
export function packWorkingTree(tgzFile) {
  const files = workingTreeFiles();
  const listFile = `${tgzFile}.files`;
  fs.writeFileSync(listFile, `${files.join('\n')}\n`);
  try {
    execFileSync(TAR, ['-czf', tgzFile, '-C', REPO_ROOT, '-T', listFile]);
  } finally {
    fs.rmSync(listFile, { force: true });
  }
  const commit = git(['rev-parse', '--short', 'HEAD']).trim();
  const dirty = Boolean(git(['status', '--porcelain']).trim());
  return { commit, dirty, files };
}
