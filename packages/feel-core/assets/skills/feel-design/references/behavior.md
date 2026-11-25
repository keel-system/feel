# Comportamiento: cuándo una condición es del diseño y cuándo del backend

Criterios para declarar `visible`, `disabled`, `readonly` y `required` condicionales, opciones que dependen de
otro campo y `reset` (DSL 0.2). Formato y raíces permitidas: `{{feel:docs}}/dsl-reference.md` (*Condiciones*). El
generador lo cablea todo (lo que se ve, lo que se valida, lo que espera): el diseño solo dice **qué** depende de
**qué**.

## Es del diseño cuando

| Señal en Figma o en la conversación | Se escribe |
|---|---|
| Un campo aparece al elegir algo («Empresa» muestra el CIF) | `visible: { when: form.type, eq: business }` en el campo que aparece |
| Un campo pasa a ser obligatorio por otro («si marcas regalo, pon una nota») | `required: { when: form.gift, eq: true }` |
| Un select depende de otro (país → provincia) | `options.params: { country: form.country }` en el dependiente y `reset: [province]` en el del que depende |
| Un botón solo para ciertos usuarios o estados de la fila | `visible` de la acción con `session.permissions` o `item.status` |
| Un bloque solo para un rol | `visible` de la sección con `session.roles` (oculta, no pide sus datos) |
| Un campo que se ve pero no se cambia (el email en el perfil) | `readonly: true` (se envía) o `disabled` (no se edita) |

Pregunta con `AskUserQuestion` qué pasa en cada rama: qué se ve, qué se exige y qué se vacía. Recomienda
`reset` siempre que un select dependa de otro: sin él, el usuario puede enviar una provincia de otro país.

## Es del backend cuando

- **Decide la seguridad.** Ocultar «Aprobar» a quien no tiene el permiso es diseño; impedir que lo apruebe es
  del backend. La condición mejora la interfaz, nunca sustituye la autorización del servidor.
- **Depende de datos que la interfaz no tiene** (stock, límites de crédito, reglas fiscales): pide que la
  operación lo devuelva (un campo `canApprove`, `status`) y condiciona sobre `item.*`; o declara la demanda con
  `needs`. No reconstruyas la regla del negocio en el spec.
- **Es una validación de unicidad o de existencia** (el email ya existe): eso es validación remota (D3).

## Cómo escribirlas

- Condiciona sobre **valores del contrato**: `eq` con un valor que el campo no puede tomar es `CHK-CONDITION`.
- Una condición por intención; si necesitas tres `all` anidados, probablemente falta un dato en la respuesta.
- `visible` en el campo que aparece, no en el que lo dispara. Un `required` condicional solo lee `form.*` y
  `session.*`: se comprueba al enviar.
- Un campo oculto no se valida: no hace falta repetir la condición de `visible` en `required`.
