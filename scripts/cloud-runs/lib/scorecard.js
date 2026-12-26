// La medida de una corrida de /feel-generate-<generador> (PLAN-FEEL-REACT.md, R4): lo que el clasificador (R5) y el registro
// (docs/corridas/) leen. Sale de lo que trae cloud-runs.js del sandbox, nunca del informe del agente:
//   gates.txt + gates/*.log   las puertas finales repetidas sin el agente (judge-run.sh)
//   footprint.txt             qué archivos tocó el agente desde el build (git diff --name-status)
//   agent.jsonl               tokens, turnos y el informe final (evento `result`)
//   project/                  el proyecto: informes de la puerta de fidelidad, sus excepciones y los TODO(feel)
import fs from 'node:fs';
import path from 'node:path';
import { todoInventory } from '../../../packages/feel-react/src/lib/todos.js';

const readIf = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
const count = (text, word) => Number(new RegExp(`(\\d+) ${word}`).exec(text ?? '')?.[1] ?? 0);

/** `<puerta>=<código>` por línea → { puerta: código }. */
export function parseGates(text) {
  const gates = {};
  for (const line of (text ?? '').split(/\r?\n/)) {
    const match = /^([\w:-]+)=(\d+)$/.exec(line.trim());
    if (match) gates[match[1]] = Number(match[2]);
  }
  return gates;
}

// Una cuota agotada, dicha por el CLI («You've hit your 5-hour limit», «usage limit reached»).
export const QUOTA_PATTERN = /usage limit|limit reached|hit your [^ ]* ?limit|out of (extra )?usage/i;

/**
 * Los tokens, turnos y el informe de un `claude -p --output-format stream-json`. El orquestador cierra un turno cada vez
 * que espera a un subagente en segundo plano, y cada turno deja su `result` (offering, 2026-12-17: cuatro). Los turnos se
 * suman; los tokens, del `modelUsage` del ÚLTIMO, que acumula la sesión entera con sus subagentes (el `usage` de un
 * `result` es solo el de su turno). Sin `result` (el agente murió), la suma de los `usage` de los mensajes, sin repetir id.
 * `finished`: el último turno acabó sin error. `quota`: el último dice que se agotó la cuota.
 */
export function agentUsage(jsonl) {
  const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 };
  const add = (u = {}) => {
    usage.inputTokens += u.input_tokens ?? u.inputTokens ?? 0;
    usage.outputTokens += u.output_tokens ?? u.outputTokens ?? 0;
    usage.cacheReadTokens += u.cache_read_input_tokens ?? u.cacheReadInputTokens ?? 0;
    usage.cacheCreationTokens += u.cache_creation_input_tokens ?? u.cacheCreationInputTokens ?? 0;
  };
  const results = [];
  const seen = new Set();
  for (const line of (jsonl ?? '').split('\n')) {
    if (!line.trim()) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === 'result') results.push(event);
    else if (event.type === 'assistant' && event.message?.usage && !seen.has(event.message.id)) {
      seen.add(event.message.id);
      add(event.message.usage);
    }
  }
  const last = results.at(-1) ?? null;
  if (last) {
    Object.assign(usage, { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 });
    if (last.modelUsage) for (const model of Object.values(last.modelUsage)) add(model);
    else for (const result of results) add(result.usage);
  }
  const report = [...results].reverse().find((r) => !r.is_error && typeof r.result === 'string')?.result ?? null;
  return {
    finished: Boolean(last) && !last.is_error,
    error: last ? Boolean(last.is_error) : null,
    quota: Boolean(last?.is_error && QUOTA_PATTERN.test(String(last.result ?? ''))),
    results: results.length,
    turns: results.length ? results.reduce((n, r) => n + (r.num_turns ?? 0), 0) : null,
    // Los minutos de la sesión entera los da quien la vigila (run.json): el duration_ms de un `result` es el de su turno.
    minutes: null,
    costUsd: last?.total_cost_usd ?? null,
    ...usage,
    report
  };
}

/** Los informes de la puerta de fidelidad: por pantalla, lo medido, los hallazgos y lo que falla sin excepción. */
export function fidelityOf(projectDir) {
  const dir = path.join(projectDir, 'accept', 'design-fidelity');
  const screens = [];
  if (fs.existsSync(dir)) {
    for (const file of fs.readdirSync(dir, { recursive: true }).filter((f) => /report\.json$/.test(f)).sort()) {
      const report = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      const similarities = (report.measures ?? []).map((m) => m.similarity).filter((s) => typeof s === 'number');
      const typography = (report.measures ?? []).reduce((t, m) => ({ compared: t.compared + (m.typography?.compared ?? 0), off: t.off + (m.typography?.off ?? 0) }), { compared: 0, off: 0 });
      screens.push({
        page: report.page,
        screen: report.screen?.replace(/-$/, '') || 'page',
        minSimilarity: similarities.length ? Math.min(...similarities) : null,
        typography,
        findings: (report.findings ?? []).length,
        failing: (report.failing ?? []).length
      });
    }
  }
  const exceptions = JSON.parse(readIf(path.join(projectDir, 'accept', 'design-fidelity.exceptions.json')) ?? '{"exceptions":[]}').exceptions ?? [];
  return { screens, exceptions };
}

/** La huella: los archivos que tocó el agente, separados entre los del generador (`@generated`) y los suyos. */
export function footprintOf(text, projectDir, generator = 'feel-react') {
  const changes = (text ?? '').split(/\r?\n/).filter(Boolean).map((line) => {
    const [status, ...rest] = line.split('\t');
    return { status: status[0], file: rest.at(-1) };
  });
  // Del generador es lo que dice el manifiesto (owner: generator): también package.json o las configuraciones, que no
  // pueden llevar la cabecera `@generated` (offering, 2026-12-17: el agente añadió una fuente a package.json y la
  // cabecera no lo vio). Sin manifiesto, la cabecera.
  const manifest = JSON.parse(readIf(path.join(projectDir, 'feel-generated.json')) ?? 'null')?.files ?? null;
  const generated = changes.filter(({ file, status }) => {
    if (status === 'A') return false;
    if (manifest) return manifest[file]?.owner === 'generator';
    const content = readIf(path.join(projectDir, file));
    return content !== null && content.split('\n', 3).some((l) => l.includes(`@generated by ${generator}`));
  });
  return {
    added: changes.filter((c) => c.status === 'A').length,
    modified: changes.filter((c) => c.status === 'M').length,
    deleted: changes.filter((c) => c.status === 'D').length,
    generatedEdited: generated.map((c) => c.file)
  };
}

/** El scorecard de una corrida traída a `runDir` (el proyecto, en `runDir/project` o donde diga `projectDir`). */
export function scorecard(runDir, { projectDir = path.join(runDir, 'project'), generator = 'feel-react' } = {}) {
  const gates = parseGates(readIf(path.join(runDir, 'gates.txt')));
  const accept = readIf(path.join(runDir, 'gates', 'accept.log'));
  return {
    gates,
    acceptance: { passed: count(accept, 'passed'), failed: count(accept, 'failed'), flaky: count(accept, 'flaky') },
    fidelity: fidelityOf(projectDir),
    todos: fs.existsSync(projectDir) ? todoInventory(projectDir) : null,
    footprint: footprintOf(readIf(path.join(runDir, 'footprint.txt')), projectDir, generator),
    agent: agentUsage(readIf(path.join(runDir, 'agent.jsonl'))),
    evolutionPending: fs.existsSync(path.join(projectDir, 'EVOLUTION.md'))
  };
}

/** El scorecard en Markdown, para leerlo de un vistazo. */
export function scorecardMarkdown(card, title) {
  const gates = Object.entries(card.gates).map(([gate, code]) => `${gate} ${code === 0 ? 'OK' : `FALLA (${code})`}`).join(' · ');
  const lines = [
    `# ${title}`,
    '',
    `- **Puertas (sin el agente):** ${gates || 'sin juzgar'}`,
    `- **Aceptación:** ${card.acceptance.passed} pasan, ${card.acceptance.failed} fallan${card.acceptance.flaky ? `, ${card.acceptance.flaky} inestables` : ''}`,
    `- **Excepciones de la puerta de fidelidad:** ${card.fidelity.exceptions.length}`,
    `- **TODO(feel) que quedan:** ${card.todos?.total ?? '—'}${card.todos?.total ? ` (${Object.entries(card.todos.byKind).map(([k, n]) => `${k} ${n}`).join(', ')})` : ''}`,
    `- **Huella:** ${card.footprint.added} añadidos, ${card.footprint.modified} modificados, ${card.footprint.deleted} borrados; generados editados: ${card.footprint.generatedEdited.length ? card.footprint.generatedEdited.join(', ') : 'ninguno'}`,
    `- **Agente:** ${card.agent.finished ? 'terminó' : 'NO terminó'}${card.agent.quota ? ' (CUOTA AGOTADA: la corrida no se clasifica)' : card.agent.error ? ' con error' : ''}, ${card.agent.turns ?? '—'} turnos en ${card.agent.results ?? 0} resultados, ${card.agent.minutes ?? '—'} min, ${card.agent.outputTokens} tokens de salida, ${card.agent.inputTokens + card.agent.cacheReadTokens + card.agent.cacheCreationTokens} de entrada (con caché)${card.agent.costUsd != null ? `, ${card.agent.costUsd.toFixed(2)} USD a precio de lista` : ''}`,
    `- **EVOLUTION.md pendiente:** ${card.evolutionPending ? 'sí' : 'no'}`,
    '',
    '## Fidelidad por pantalla',
    '',
    '| Página | Pantalla | Similitud mínima | Tipografía desviada | Hallazgos | Fallan |',
    '|---|---|---|---|---|---|',
    ...card.fidelity.screens.map((s) => `| ${s.page} | ${s.screen} | ${s.minSimilarity ?? '—'} | ${s.typography.off}/${s.typography.compared} | ${s.findings} | ${s.failing} |`),
    '',
    '## Excepciones (las juzga el clasificador)',
    '',
    ...(card.fidelity.exceptions.length ? card.fidelity.exceptions.map((e) => `- \`${e.page}\` · ${e.anchor ?? 'page'} · ${e.metric}: ${e.reason}`) : ['Ninguna.']),
    ''
  ];
  return lines.join('\n');
}
