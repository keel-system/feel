// El MCP de Figma en una corrida de la nube (PLAN-FEEL-ASTRO.md, N2): la red que necesita, la autorización que hace el
// usuario en su navegador y el cierre de la sesión. `claude -p` no puede abrir un navegador, así que el login se hace
// antes, con `claude mcp login --no-browser` dentro del sandbox: aquí se enseña su URL, se recoge la vuelta en este
// equipo y se entrega al momento (el código de Figma dura muy poco). El código y los tokens no se escriben en ningún log
// ni en run.json.
import http from 'node:http';
import { REMOTE_WORKSPACE, execInSandbox, lastLine, parseKeyValues, sbxCloud } from './sandbox.js';

export const FIGMA_SCRIPT = 'figma-session.sh';
export const REDACT_SCRIPT = 'redact-results.py';
export const FIGMA_MCP_URL = 'https://mcp.figma.com/mcp';
// Fijo, para que la vuelta del navegador llegue a este equipo: http://localhost:<puerto>/callback.
export const CALLBACK_PORT = 43117;
// El MCP, sus recursos (`www`) y el canje del código, que Figma sirve en `api`.
export const FIGMA_NETWORK = ['mcp.figma.com:443', 'www.figma.com:443', 'api.figma.com:443'];

// ---------------------------------------------------------------- funciones puras

/** Las reglas de `sbx --cloud policy ls`: { allow: [...], deny: [...] }. */
export function parsePolicy(output) {
  const policy = { allow: [], deny: [] };
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^(allow|deny)\s+(\S+)/);
    if (match) policy[match[1]].push(match[2]);
  }
  return policy;
}

/**
 * Los dominios con los que se crea el sandbox: todos los de la cuenta más los de Figma. Van todos porque no está medido si
 * `--allow-network` suma a la política de la cuenta o la sustituye: así vale en los dos casos.
 */
export const runNetwork = (accountAllow) => [...new Set([...accountAllow, ...FIGMA_NETWORK])];

/** Lo que falta en la red de un sandbox respecto a la que se pidió. */
export const missingNetwork = (wanted, actual) => wanted.filter((pattern) => !actual.includes(pattern));

/** La URL de autorización que da Claude Code: comprueba a dónde vuelve y devuelve su `state`. */
export function parseAuthorizeUrl(text, { port = CALLBACK_PORT } = {}) {
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new Error('Claude Code no dio una URL de autorización');
  }
  const back = url.searchParams.get('redirect_uri') ?? '';
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+\/callback$/.test(back) || new URL(back).port !== String(port)) {
    throw new Error(`la autorización no vuelve a http://localhost:${port}/callback`);
  }
  const state = url.searchParams.get('state');
  if (!state) throw new Error('la URL de autorización no lleva `state`');
  return { url: url.href, state };
}

/**
 * La URL a la que vuelve el navegador. Devuelve { answer } para entregarla, o { error } con un texto que nunca lleva el
 * código. `denied`: el usuario (o Figma) la rechazó y no vale la pena seguir esperando.
 */
export function parseCallback(text, { state, port = CALLBACK_PORT }) {
  let url;
  try {
    url = new URL(text.trim());
  } catch {
    return { error: 'no es una URL: copia la dirección completa de la barra del navegador' };
  }
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.port !== String(port) || url.pathname !== '/callback') {
    return { error: `no es la dirección de vuelta (http://localhost:${port}/callback?…)` };
  }
  if (url.searchParams.get('state') !== state) return { error: 'es de otra autorización: usa la última URL que se ha enseñado' };
  const denied = url.searchParams.get('error');
  if (denied) return { error: `Figma no la concedió (${denied.replace(/[^\w-]/g, '').slice(0, 40)})`, denied: true };
  if (!url.searchParams.get('code')) return { error: 'la dirección de vuelta no trae el código' };
  // Entera, también con `iss`: Claude Code lo comprueba.
  return { answer: url.href };
}

// ---------------------------------------------------------------- la vuelta del navegador

const PAGE = (text) => `<!doctype html><meta charset="utf-8"><title>feel</title><p style="font:16px system-ui;margin:3rem">${text}</p>`;

/**
 * Espera la vuelta en http://localhost:<port>/callback, en IPv4 e IPv6 (el navegador elige). Si `input` es una terminal,
 * vale también pegar la dirección. Resuelve con la respuesta que hay que entregar.
 */
export function waitForCallback({ state, port = CALLBACK_PORT, timeoutMs, input = process.stdin, log = console.log }) {
  return new Promise((resolve, reject) => {
    const servers = [];
    const terminal = Boolean(input?.isTTY);
    let pendingText = '';
    const finish = (settle, value) => {
      clearTimeout(timer);
      if (terminal) {
        input.off('data', onText);
        input.pause();
      }
      for (const server of servers) {
        server.close();
        server.closeIdleConnections();
      }
      settle(value);
    };
    const take = (text) => {
      const result = parseCallback(text, { state, port });
      if (result.answer) finish(resolve, result.answer);
      else if (result.denied) finish(reject, new Error(result.error));
      return result;
    };
    const onText = (chunk) => {
      pendingText += chunk;
      if (!pendingText.includes('\n')) return;
      const line = pendingText.trim();
      pendingText = '';
      if (!line) return;
      const { error } = take(line);
      if (error) log(error);
    };
    const timer = setTimeout(() => finish(reject, new Error('nadie autorizó a tiempo')), timeoutMs);
    if (terminal) input.on('data', onText);

    const hosts = ['127.0.0.1', '::1'];
    let failed = 0;
    for (const host of hosts) {
      const server = http.createServer((request, response) => {
        const respond = (code, text) => response.writeHead(code, { 'content-type': 'text/html; charset=utf-8', connection: 'close' }).end(PAGE(text));
        if (!request.url.startsWith('/callback')) return respond(404, 'Nada aquí.');
        const { error } = take(`http://localhost:${port}${request.url}`);
        respond(error ? 400 : 200, error ?? 'Respuesta recibida. Vuelve a la terminal.');
      });
      server.on('error', (err) => {
        failed++;
        if (failed < hosts.length) return;
        if (terminal) log(`no se puede escuchar en el puerto ${port}: pega aquí la dirección a la que vuelva el navegador`);
        else finish(reject, new Error(`no se puede escuchar en el puerto ${port} (${err.code}); repítelo en una terminal para pegar la dirección`));
      });
      server.listen(port, host);
      servers.push(server);
    }
  });
}

// ---------------------------------------------------------------- en el sandbox

async function session(sandbox, args, options = {}) {
  const command = `bash ${REMOTE_WORKSPACE}/${FIGMA_SCRIPT} ${args}`;
  const result = options.input === undefined
    ? await execInSandbox(sandbox, command, { quiet: true, allowFailure: true })
    : await sbxCloud(['exec', '-i', sandbox, 'bash', '-lc', command], { quiet: true, allowFailure: true, input: options.input });
  if (result.code !== 0) throw new Error(`el sandbox no responde (${args.split(' ')[0]}): ${lastLine(result.output)}`);
  return parseKeyValues(result.output);
}

export const addFigma = (sandbox, url = FIGMA_MCP_URL) => session(sandbox, `add ${url} ${CALLBACK_PORT}`);
export const checkFigma = async (sandbox) => (await session(sandbox, 'check')).mcp;

/** Cierra la sesión (revoca y borra los tokens del sandbox). No lanza: quien llama borra el sandbox en todo caso. */
export async function closeFigma(sandbox) {
  try {
    return (await session(sandbox, 'logout')).session === 'closed';
  } catch {
    return false;
  }
}

/** La red del sandbox recién creado: que no falte ningún dominio de los pedidos y que Figma y npm respondan. */
export async function checkNetwork(sandbox, wanted) {
  const policy = parsePolicy((await sbxCloud(['policy', 'ls', sandbox], { quiet: true })).output);
  const missing = missingNetwork(wanted, policy.allow);
  if (missing.length) throw new Error(`a la red del sandbox le faltan ${missing.length} dominios: ${missing.slice(0, 5).join(', ')}`);
  const probes = ['https://mcp.figma.com/.well-known/oauth-protected-resource', 'https://api.figma.com/.well-known/oauth-authorization-server', 'https://www.figma.com/', 'https://registry.npmjs.org/yaml'];
  const script = probes.map((url) => `curl -s -o /dev/null -m 20 ${url} || echo "blocked=${url}"`).join('\n');
  const { output } = await execInSandbox(sandbox, script, { quiet: true, allowFailure: true });
  const blocked = output.split(/\r?\n/).filter((line) => line.startsWith('blocked=')).map((line) => line.slice(8));
  if (blocked.length) throw new Error(`el sandbox no llega a ${blocked.join(', ')}`);
}

/** La autorización entera. Lanza si no acaba con el MCP conectado. */
export async function authorizeFigma(sandbox, { timeoutMs = 10 * 60_000, log = console.log, input } = {}) {
  const started = await session(sandbox, 'login');
  if (!started.authorizeUrl) throw new Error(`el login no empezó: ${started.error ?? 'sin URL'}`);
  const { url, state } = parseAuthorizeUrl(started.authorizeUrl);
  const callback = waitForCallback({ state, timeoutMs, log, ...(input ? { input } : {}) });
  log(`\nAbre esta dirección en el navegador de ESTE equipo y autoriza a Claude Code en Figma:\n\n${url}\n`);
  log(`Espero ${Math.round(timeoutMs / 60_000)} min. La respuesta se recoge sola; si el navegador da error, pega aquí la dirección a la que haya vuelto.`);
  const done = await session(sandbox, 'answer', { input: await callback });
  if (done.login !== 'ok') throw new Error(`Figma no aceptó la respuesta (${done.error ?? 'sin detalle'}): repite authorize`);
  const mcp = await checkFigma(sandbox);
  if (mcp !== 'connected') throw new Error(`sesión iniciada, pero el MCP no conecta (${mcp})`);
}
