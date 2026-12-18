# Corrida 2026-12-17 — `offering`, local con el MCP de Figma

| Etiqueta | Valor |
|---|---|
| `Diseño` | `offering` (1 módulo, 1 página, 3 drawers, pestañas por producto; contrato provisional) |
| `feel-system` | `189d591` (lanzador local `scripts/cloud-runs/local-run.js`) |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `control` (la misma app que la corrida de la nube sin MCP, `2026-12-17-offering.md`) |
| `Puertas` | `typecheck · lint · feel:check · test · build · design:fidelity OK; accept 6/7` → `7/7` con F20 |
| `Aceptación` | `6 / 1` (el fallo era F20; con el arreglo, `7 / 0`) |
| `Fidelidad` | `página 0,983; formulario 0,985; banner 0,981; tipografía 0/33` (sin MCP: products 0,757) |
| `Excepciones` | `7` (las mismas causas de diseño que en la nube) |
| `TODO(feel) que quedan` | `1 custom-action (legítimo)` |
| `Huella` | `37 / 16 / 0; generados editados: package.json (la fuente Poppins)` |
| `Clasificación` | sin pasar por `feel-run-classifier`: las excepciones son las de la corrida de la nube, ya clasificadas |
| `Huecos` | `F20` |
| `Tokens` | `102 k / 11,4 M (de la transcripción)` |
| `Sandbox` | ninguno: local, 38,5 min |

## Lo que confirma

- **El MCP era la diferencia de fidelidad.** Con `get_design_context`, `get_variable_defs` y `get_screenshot`, la página da 0,983. Sin ellos, en la nube, `products` daba 0,757. Las corridas con diseño real se hacen en local, con MCP; los sandboxes, solo para checks y tests.
- **F20, un hueco de la aceptación neutral (feel-core):**
  - un formulario con `on.success: {}` pasa `--ready` y el generador no emite nada al enviarlo con éxito;
  - la aceptación, sin pasos visibles, esperaba un aviso genérico que ningún generador emite;
  - el agente lo informó bien, como un fallo que no podía arreglar, y no tocó el test;
  - arreglo: el servidor de mocks registra las peticiones (`GET /__feel/requests`) y la aceptación comprueba que la operación llegó (`mocks.sent`);
  - con él, la app real pasa 7 de 7.
- **Windows:** la salida `stream-json` de `claude -p` no llega al archivo, por el lanzador de Chocolatey. El juicio reconstruye `agent.jsonl` desde la transcripción de `~/.claude/projects`.
