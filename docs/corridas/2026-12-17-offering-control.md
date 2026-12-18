# Corrida 2026-12-17 — `offering`, control local con MCP (cierra el ciclo)

| Etiqueta | Valor |
|---|---|
| `Diseño` | `offering` (1 módulo, 1 página, 3 drawers, pestañas por producto; contrato provisional) |
| `feel-system` | `354f436` (F16–F20 y la regla del revisor de diseño) |
| `Modelo del agente` | `claude-sonnet-5-5` |
| `Papel` | `control` |
| `Puertas` | `typecheck · lint · feel:check · test · build · accept · design:fidelity OK` |
| `Aceptación` | `7 / 0` |
| `Fidelidad` | `página 0,991; header 1; footer 0,997; products 0,892; menú del select 0,868 (tipografía 0/9); formulario 0,963` |
| `Excepciones` | `6` (las de diseño ya clasificadas: drawers con scroll, un modal que cita la pantalla, ejemplo más corto que el frame) |
| `TODO(feel) que quedan` | `1 custom-action (legítimo)` |
| `Huella` | `39 / 15 / 0; generados editados: ninguno` |
| `Clasificación` | sin hallazgos nuevos: las 6 excepciones ya estaban clasificadas como huecos del diseño |
| `Huecos` | ninguno nuevo |
| `Tokens` | `127 k / 11 M (de la transcripción)` |
| `Sandbox` | ninguno: local, 43,7 min |

## Qué midió de los arreglos

- **F20:** la aceptación pasa 7 de 7 con el `on.success: {}` del formulario.
- **F18:** sin dependencias nuevas. `package.json` está intacto y la fuente se carga desde `theme.css`.
- **F19:** la puerta abre el select y mide su menú (0,868). Ya no hace falta la excepción `present`, y el agente ajustó el menú al frame.
- **F16 y F17:** los pasos se pintan como lista y las opciones usan su fila, sin consultas repetidas.
- **Regla del revisor:** el agente gastó los dos ciclos de diseño arreglando diferencias de geometría. Deja abiertas solo las de 1–2 px, que nombra una a una (logo del pie, borde, botón y un gris).

## Notas

- `products` baja de 0,983 a 0,892. Sigue muy por encima del umbral (0,6), y el recorte enseña:
  - selects con el borde más claro y algo más estrechos;
  - casillas redondeadas;
  - el primer select sin el valor preseleccionado, un hueco del diseño ya clasificado (el ejemplo del contrato no marca ninguna opción por defecto).

  Es una variación de la composición del agente, no de la herramienta.
- El ciclo de `offering` queda **cerrado**: puertas en verde sin el agente, sin huecos nuevos del generador ni de la puerta, y la fidelidad dentro de los umbrales.
