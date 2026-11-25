# Fragmentos: cuándo extraer un grupo de campos o de secciones

Criterios para decidir si algo que se repite en el diseño va a `specs/<app>/fragments/` (DSL 0.2) o se queda
escrito en cada página. Un fragmento se expande antes de validar y de generar: **no cambia lo que se genera**, solo
dónde se escribe. Por eso la pregunta no es técnica sino de diseño: ¿es la misma pieza, o dos que hoy se parecen?

## Extrae un fragmento cuando

| Señal | Ejemplo | Por qué |
|---|---|---|
| El **mismo grupo de campos** aparece en dos o más formularios y debe cambiar a la vez | Dirección postal en el alta de cliente y en el checkout; nombre y precio en el alta rápida y en la edición | Un cambio del diseñador (un campo nuevo, otra validación) se hace una vez y llega a todas las páginas. |
| Un grupo se repite **dentro de la misma página** con otro sentido | Dirección de envío y de facturación | `with: { prefix: shipping }` lo convierte en `shipping.street`, `shipping.city`: un objeto anidado del cuerpo. |
| Un **bloque de secciones** idéntico vive en varias páginas | Un banner de avisos, un resumen del carrito en el checkout y en la confirmación | Las secciones salen con su `id` (o `<prefix>-<id>`), sus acciones y sus `needs`. |
| Es un **componente del sistema de diseño** en Figma (una instancia que se repite) | La tarjeta de dirección del design system | Si en Figma es una sola pieza, en el spec también. |

## No lo extraigas cuando

- **Se parecen hoy pero evolucionan aparte.** El formulario de registro y el de perfil comparten email y nombre,
  pero el de registro tiene contraseña y el de perfil no deja cambiar el email. Dos páginas, dos listas.
- **Solo se repite una vez.** Un fragmento usado en un solo sitio es una indirección sin beneficio.
- **Cambia un detalle en cada uso** (una etiqueta, un `required`). `use` no admite sobrescribir: si necesitas
  tocar el fragmento en cada página, no es el mismo fragmento.
- **Es el chrome de la app** (cabecera, menú, pie): eso es un layout, no un fragmento de secciones.

## Cómo se escribe

```bash
feel add fragment address                 # fragmento de campos
feel add fragment cart-summary --sections # fragmento de secciones
```

```yaml
# specs/<app>/fragments/address.fragment.feel.yaml
fragment: address
description: Dirección postal
fields:
  - { name: street, label: Calle, widget: input, required: true }
  - { name: city, label: Ciudad, widget: input, required: true }
```

```yaml
# en una sección de una página
fields:
  - { name: email, label: Email, widget: input, type: email }
  - use: address                          # street, city
  - { use: address, with: { prefix: billing } }   # billing.street, billing.city
```

Un fragmento de campos sirve en `fields` y en `filters`; uno de secciones, en `sections` de una página, una
pestaña o un modal. Un fragmento puede usar otros (sin ciclos). Los nombres de los campos siguen siendo los del
contrato: `CHK-FORM-FIELD` los compara con el cuerpo de la operación igual que si estuvieran escritos en la página.

## Preguntas al diseñador

- «Este grupo aparece en N pantallas: ¿cambia siempre a la vez?» Si la respuesta es «casi siempre», pregunta por
  la excepción antes de extraer.
- «¿Envío y facturación son la misma dirección con otro nombre, o tienen campos distintos?»
