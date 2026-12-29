import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { blocked } from '../lib/guard.js';

test('guard: no se cierran procesos por su nombre', () => {
  for (const command of ['taskkill //F //IM node.exe >/dev/null 2>&1; echo done', 'cd x && taskkill /IM chrome.exe /F', 'taskkill /F /FI "IMAGENAME eq node.exe"', 'pkill -f vite', 'Stop-Process -Name node -Force', 'Get-Process node | Stop-Process -Force', "wmic process where name='node.exe' delete"]) assert.ok(blocked(command), command);
  for (const command of ['taskkill //PID 21192 //F', 'Stop-Process -Id 13504,29780 -Force', 'Get-Process -Id 12 | Stop-Process', 'netstat -ano | grep 4317', 'npm run accept', undefined]) assert.equal(blocked(command), null, command);
});

test('guard: como hook, sale con 2 y dice el motivo', () => {
  const run = (command) => spawnSync(process.execPath, [fileURLToPath(new URL('../lib/guard.js', import.meta.url))], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8' });
  const stopped = run('taskkill //F //IM node.exe');
  assert.equal(stopped.status, 2);
  assert.match(stopped.stderr, /by the PID/);
  assert.equal(run('npm test').status, 0);
});
