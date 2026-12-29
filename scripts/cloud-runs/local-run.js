#!/usr/bin/env node
// Las corridas de /feel-generate-<generador> EN LOCAL, con el MCP de Figma del usuario (PLAN-FEEL-REACT.md, R4). Los sandboxes
// de la nube son solo para checks y tests (decisión del usuario, 2026-12-17), y sin MCP el agente compone a ojo:
// offering salió con 0,757 en la nube frente a 0,984 con MCP. Trabaja sobre una COPIA del workspace de diseño, así que
// nunca escribe en el original. Al terminar el agente, `judge` repite las puertas sin él y escribe el scorecard
// (lib/scorecard.js), como las corridas de la nube. Gasta la cuota de la suscripción: con visto bueno.
//
//   node scripts/cloud-runs/local-run.js launch --workspace <dir> --app <app> [--generator react|angular|astro] [--model <id>] [--dir <carpeta>] [--accept-unapproved]
//   node scripts/cloud-runs/local-run.js status <corrida>
//   node scripts/cloud-runs/local-run.js judge  <corrida>      cuando el agente terminó: puertas sin él, huella y scorecard
//
// Una CORRIDA es una carpeta (<dir>/<app>-<generador>-<AAAAMMDD-HHMM>/) con run.json, design/ (la copia del workspace, con la app
// generada en design/apps/<app>-<generador>), agent.jsonl/.err, gates.txt, gates/ y el scorecard.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT, createBatchDir, minutesBetween, parseArgs, readJson, resolveBatchDir, timestamp, writeJson } from './lib/sandbox.js';
import { runGenerator } from './lib/generators.js';
import { scorecard, scorecardMarkdown } from './lib/scorecard.js';

const RUN_FILE = 'run.json';
const DEFAULT_DIR = path.join(fs.existsSync('D:/') ? 'D:/feel-eval' : path.join(process.env.USERPROFILE ?? process.env.HOME, 'feel-eval'), 'local-runs');
const NOT_COPIED = new Set(['apps', 'node_modules', '.git']);
const GATES = ['typecheck', 'lint', 'feel:check', 'test', 'build', 'accept', 'design:fidelity'];
const isWindows = process.platform === 'win32';

const run = (command, args, cwd, extra = {}) => {
  // El shell solo para npm (en Windows es npm.cmd): con él, una ruta con espacios o un argumento con espacios se rompen.
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', shell: isWindows && command === 'npm', ...extra });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} falló (${result.status}):\n${(result.stdout ?? '').slice(-2000)}${(result.stderr ?? '').slice(-2000)}`);
  return result.stdout;
};
/**
 * El entorno del agente: sin los conectores de claude.ai de la cuenta (correo, Drive…) y sin las variables de la sesión de Claude Code
 * desde la que se lanza. CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0: si el orquestador cierra un turno con un subagente en marcha,
 * `claude -p` espera a que termine.
 */
const agentEnv = () => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^CLAUDE(CODE$|_CODE_|_PID$|_EFFORT$)/.test(name) || name === 'CLAUDE_CODE_GIT_BASH_PATH')),
  CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS: '0',
  ENABLE_CLAUDEAI_MCP_SERVERS: 'false'
});
/** Los demás servidores MCP del usuario: trabaja sin pedir permiso, así que del exterior solo ve Figma, como en la nube. */
const OTHER_MCP = ['stitch', 'pencil', 'excalidraw', 'plugin_postman_postman', 'plugin_claude-platform_docs'].map((name) => `mcp__${name}`);

/** Los ajustes del agente: un hook que no le deja cerrar procesos por su nombre (lib/guard.js). Fuera del proyecto, para no entrar en su huella. */
function agentSettings(runDir) {
  const file = path.join(runDir, 'agent-settings.json');
  const command = `"${process.execPath.replaceAll('\\', '/')}" "${path.join(REPO_ROOT, 'scripts', 'cloud-runs', 'lib', 'guard.js').replaceAll('\\', '/')}"`;
  writeJson(file, { hooks: { PreToolUse: [{ matcher: 'Bash|PowerShell', hooks: [{ type: 'command', command }] }] } });
  return file;
}

const projectOf = (runDir, { app, generator }) => path.join(runDir, 'design', 'apps', runGenerator(generator).project(app));
const resolveRun = (ref, dir = DEFAULT_DIR) => resolveBatchDir(ref, dir, RUN_FILE);
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function launch(options) {
  const workspace = path.resolve(options.workspace ?? '');
  const app = options.app;
  const generator = runGenerator(options.generator);
  if (!app || !fs.existsSync(path.join(workspace, 'specs', app, 'app.feel.yaml'))) throw new Error(`falta --workspace <dir> --app <app> (${workspace})`);
  const runDir = createBatchDir(options.dir ?? DEFAULT_DIR, `${app}-${generator.id}-${timestamp()}`);
  const design = path.join(runDir, 'design');
  console.log(`corrida: ${runDir}`);
  // La copia lleva .env (FIGMA_TOKEN, para `feel-react figma export`): es local, en la carpeta de la corrida.
  fs.cpSync(workspace, design, { recursive: true, filter: (from) => !NOT_COPIED.has(path.relative(workspace, from).split(path.sep)[0]) });
  console.log(`▸ ${generator.name} build`);
  run(process.execPath, [generator.cli, 'build', app, '--ui', 'vendor', '--defaults', ...(options['accept-unapproved'] ? ['--accept-unapproved'] : [])], design);
  const project = projectOf(runDir, { app, generator: generator.id });
  console.log('▸ npm install');
  run('npm', ['install', '--no-audit', '--no-fund'], project);
  // La huella del agente: git diff desde aquí.
  run('git', ['init', '-q'], project);
  run('git', ['add', '-A'], project);
  run('git', ['-c', 'user.name=feel', '-c', 'user.email=feel@local', 'commit', '-qm', `${generator.name} build`], project);

  const model = options.model ?? 'claude-sonnet-5-5';
  const out = fs.openSync(path.join(runDir, 'agent.jsonl'), 'w');
  const err = fs.openSync(path.join(runDir, 'agent.err'), 'w');
  // Con el MCP de Figma del usuario (plugin de ámbito de usuario: lo ve cualquier carpeta).
  const child = spawn('claude', ['-p', generator.command, '--dangerously-skip-permissions', '--model', model, '--output-format', 'stream-json', '--verbose', '--settings', agentSettings(runDir), '--disallowedTools', OTHER_MCP.join(',')], {
    cwd: project,
    detached: true,
    stdio: ['ignore', out, err],
    shell: isWindows,
    windowsHide: true,
    env: agentEnv()
  });
  child.unref();
  const record = {
    app,
    generator: generator.id,
    workspace,
    commit: execFileSync('git', ['-C', REPO_ROOT, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(),
    dirty: Boolean(execFileSync('git', ['-C', REPO_ROOT, 'status', '--porcelain'], { encoding: 'utf8' }).trim()),
    model,
    where: 'local (con el MCP de Figma)',
    pid: child.pid,
    agentStart: new Date().toISOString(),
    state: 'running'
  };
  writeJson(path.join(runDir, RUN_FILE), record);
  console.log(`agente en marcha (pid ${child.pid}): ${path.basename(runDir)}`);
}

function status(options) {
  const runDir = resolveRun(options._[1], options.dir);
  const record = readJson(path.join(runDir, RUN_FILE));
  const events = fs.existsSync(path.join(runDir, 'agent.jsonl')) ? fs.readFileSync(path.join(runDir, 'agent.jsonl'), 'utf8').split('\n').filter(Boolean) : [];
  const results = events.filter((line) => line.includes('"type":"result"')).length;
  const running = record.state === 'running' && alive(record.pid);
  console.log(`[${record.app} ${record.generator ?? 'react'}] ${running ? 'en marcha' : record.state === 'running' ? 'terminado (falta judge)' : record.state}, ${minutesBetween(record.agentStart, new Date().toISOString())} min, ${events.length} eventos, ${results} resultados`);
}

/** Cierra lo que escucha en los puertos de la aceptación (4317/4318): el agente puede dejar servidores vivos. */
function freePorts() {
  if (!isWindows) return spawnSync('bash', ['-c', 'pkill -f "vite preview|mock-server" || true']);
  const netstat = spawnSync('netstat', ['-ano'], { encoding: 'utf8' }).stdout ?? '';
  const pids = new Set(netstat.split('\n').filter((l) => /:(4317|4318)\s/.test(l) && /LISTENING/.test(l)).map((l) => l.trim().split(/\s+/).at(-1)));
  for (const pid of pids) if (pid && pid !== '0') spawnSync('taskkill', ['/F', '/T', '/PID', pid]);
  return pids;
}

/**
 * En Windows, la salida `stream-json` de `claude -p` no llega al archivo (el lanzador de Chocolatey no la reenvía;
 * offering, 2026-12-17). La sesión entera está en su transcripción (~/.claude/projects/<carpeta codificada>/): con ella se
 * escribe un agent.jsonl equivalente, con los mensajes de la sesión y sus subagentes y un `result` final
 * (tokens sumados, el último texto del orquestador como informe). Devuelve la hora del último mensaje.
 */
function agentFromTranscript(runDir, project) {
  const encoded = project.replace(/[:\\/.]/g, '-');
  const dir = path.join(process.env.USERPROFILE ?? process.env.HOME, '.claude', 'projects', encoded);
  if (!fs.existsSync(dir)) return null;
  const main = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(dir, f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  if (!main) return null;
  const subagents = path.join(main.replace(/\.jsonl$/, ''), 'subagents');
  const files = [main, ...(fs.existsSync(subagents) ? fs.readdirSync(subagents).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(subagents, f)) : [])];
  const parse = (file) => fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const events = files.flatMap(parse).filter((e) => e.type === 'assistant' || e.type === 'user');
  const usage = { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 };
  const seen = new Set();
  for (const e of events) {
    const u = e.message?.usage;
    if (e.type !== 'assistant' || !u || seen.has(e.message.id)) continue;
    seen.add(e.message.id);
    usage.inputTokens += u.input_tokens ?? 0;
    usage.outputTokens += u.output_tokens ?? 0;
    usage.cacheReadInputTokens += u.cache_read_input_tokens ?? 0;
    usage.cacheCreationInputTokens += u.cache_creation_input_tokens ?? 0;
  }
  const mainEvents = parse(main);
  const texts = mainEvents.filter((e) => e.type === 'assistant').flatMap((e) => (e.message?.content ?? []).filter((b) => b.type === 'text').map((b) => b.text));
  const turns = mainEvents.filter((e) => e.type === 'user' && typeof e.message?.content === 'string').length;
  const result = { type: 'result', subtype: 'from-transcript', is_error: false, num_turns: turns, result: texts.at(-1) ?? null, modelUsage: { transcript: usage } };
  fs.writeFileSync(path.join(runDir, 'agent.jsonl'), `${events.map((e) => JSON.stringify(e)).join('\n')}\n${JSON.stringify(result)}\n`);
  return mainEvents.map((e) => e.timestamp).filter(Boolean).at(-1) ?? null;
}

function judge(options) {
  const runDir = resolveRun(options._[1], options.dir);
  const record = readJson(path.join(runDir, RUN_FILE));
  if (record.state === 'running' && alive(record.pid)) throw new Error('el agente sigue en marcha: espera a que termine');
  const agentFile = path.join(runDir, 'agent.jsonl');
  let agentEnd = fs.statSync(agentFile).mtime.toISOString();
  if (!fs.readFileSync(agentFile, 'utf8').includes('"type":"result"')) {
    const last = agentFromTranscript(runDir, projectOf(runDir, record));
    if (last) {
      agentEnd = last;
      record.agentSource = 'transcripción (~/.claude/projects): la salida stream-json no llegó al archivo';
    }
  }
  record.agentMinutes = minutesBetween(record.agentStart, agentEnd);
  const project = projectOf(runDir, record);
  freePorts();
  fs.mkdirSync(path.join(runDir, 'gates'), { recursive: true });
  const lines = [];
  for (const gate of [...GATES, ...runGenerator(record.generator).gates]) {
    process.stdout.write(`▸ ${gate}… `);
    const result = spawnSync('npm', ['run', gate, ...(gate === 'feel:check' ? ['--', '--complete'] : [])], { cwd: project, encoding: 'utf8', shell: isWindows, env: { ...process.env, CI: '1' } });
    fs.writeFileSync(path.join(runDir, 'gates', `${gate.replace(':', '-')}.log`), `${result.stdout ?? ''}${result.stderr ?? ''}`);
    lines.push(`${gate}=${result.status}`);
    console.log(result.status === 0 ? 'ok' : `FALLA (${result.status})`);
  }
  fs.writeFileSync(path.join(runDir, 'gates.txt'), `${lines.join('\n')}\n`);
  run('git', ['add', '-A'], project);
  fs.writeFileSync(path.join(runDir, 'footprint.txt'), run('git', ['diff', '--cached', '--name-status', 'HEAD'], project));
  record.state = 'done';
  writeJson(path.join(runDir, RUN_FILE), record);
  const generator = runGenerator(record.generator);
  const card = { app: record.app, generator: generator.id, commit: record.commit, dirty: record.dirty, model: record.model, where: record.where, state: record.state, ...scorecard(runDir, { projectDir: project, generator: generator.name }) };
  card.agent.minutes = record.agentMinutes;
  writeJson(path.join(runDir, 'scorecard.json'), card);
  fs.writeFileSync(path.join(runDir, 'scorecard.md'), scorecardMarkdown(card, `Corrida local ${path.basename(runDir)} (${record.app}, ${generator.name}, feel-system ${record.commit}${record.dirty ? ' + cambios' : ''}, ${record.model}, con MCP)`));
  console.log(`scorecard: ${path.join(runDir, 'scorecard.md')}`);
}

const COMMANDS = { launch, status, judge };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = parseArgs(process.argv.slice(2));
  const command = COMMANDS[options._[0]];
  if (!command) {
    const lines = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1);
    console.log(lines.slice(0, lines.findIndex((line) => !line.startsWith('//'))).map((line) => line.replace(/^\/\/ ?/, '')).join('\n'));
    process.exit(options._[0] ? 2 : 0);
  }
  Promise.resolve(command(options)).catch((error) => {
    console.error(`error: ${error.message}`);
    process.exit(1);
  });
}
