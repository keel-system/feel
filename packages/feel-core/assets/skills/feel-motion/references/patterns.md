# Situaciones y qué hacer en cada una

Recórrelas en orden. «Coste» es lo que paga el usuario o la app; todo lo de aquí se anima sin que el navegador
recalcule la página.

## Con `motion`

| Situación | Propuesta | Función | Coste | Cuándo no |
|---|---|---|---|---|
| Ir de una página a otra | `motion.navigation: fade` en la app | Orientar | Una captura de la página por navegación; el contenido nuevo tarda 200 ms en verse entero | Herramientas en las que se navega sin parar (un puesto de caja, un centro de llamadas): `none` |
| Una página en la que se entra casi siempre desde otra (el detalle de una lista, un flujo aparte) | `motion: { enter: slide }` en esa página | Orientar: se ha entrado en algo | Igual que la anterior | `enter` es de la página de destino, se llegue desde donde se llegue: si también está en el menú, o se salta de un detalle a otro, basta el `fade` de la app. Y si lo lleva más de un tercio de todas las páginas (en una app pequeña, más de una), ya no distingue nada |
| Una página a la que se vuelve sin parar desde otras (un panel, una bandeja) | `motion: { enter: none }` | No estorbar | Ninguno | Un listado solo porque tiene filtros: filtrar, paginar, cambiar de pestaña o abrir un modal con dirección no es navegar y no se anima |
| Una sección aparece por su `visible` | `motion: { enter: fade }` en la sección | Mostrar un cambio de estado | Ninguno apreciable | Un error o un aviso urgente: que aparezca de golpe |
| Cambiar de pestaña | `motion: { enter: fade }` en la sección de la pestaña | Mostrar un cambio de estado | Ninguno apreciable | Pestañas para comparar datos: el cambio instantáneo ayuda a ver la diferencia |
| El mismo bloque sigue en la página siguiente (el resumen de un pedido por pasos) | `motion: { shared: order-summary }` en las dos secciones | Orientar: esto no ha cambiado | Una captura más por navegación | De una lista a su detalle: `shared` une secciones enteras, no una tarjeta con su ficha. Y si el contenido es distinto en cada página, engaña. `feel validate` no lo detecta |

`enter: slide` en una sección, solo si viene «de abajo» de verdad (un panel de resultados bajo un formulario).

## Sin `motion`: ya está resuelto

| Situación | Quién lo hace |
|---|---|
| Abrir y cerrar un modal, un cajón, un menú o un desplegable | El componente de la librería |
| Un aviso que confirma una acción | El componente de avisos |
| Pulsar, pasar por encima y enfocar un control | El componente |
| Esperar datos | `loading: skeleton` en la sección: reserva el sitio y evita saltos |
| Que una acción se sienta inmediata | `optimistic: true`. Mejor que animar la espera |

Si una app «se siente lenta», mira antes estas dos últimas: una animación no arregla una espera, la alarga.

## Carruseles

El paso manual (flechas, puntos, arrastrar) es la respuesta a un gesto: vale, y se describe en la `description` de la sección.
El pase automático no se propone. Si el diseño lo exige, la `description` pide un botón de pausa y que se detenga al
pasar por encima, al enfocarlo y con movimiento reducido (WCAG 2.2.2).

## Elegir el nivel

- **`subtle`**: gestión, comercio, formularios, cualquier app que se usa a diario. Es la recomendación por defecto.
- **`expressive`**: portadas, producto de consumo, primeras visitas. Mismas reglas, con más recorrido.
- **`none`**: uso intensivo y repetido, o pantallas de baja potencia. Es una decisión legítima.

## De dónde salen los límites

- Duraciones de 100 a 500 ms, y 200 a 300 ms en cambios grandes: Nielsen Norman Group, *Animation duration*.
- Solo `transform` y `opacity`: web.dev, *How to create high-performance CSS animations*.
- Desactivable con la preferencia del sistema: WCAG 2.2, criterio 2.3.3 y técnica C39.
