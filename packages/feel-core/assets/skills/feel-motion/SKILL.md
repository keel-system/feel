---
name: feel-motion
description: Propone las animaciones y transiciones de una app feel (specs/<app>/) a partir de su diseño, con el motivo y el coste de cada una y la opción de no animar, y escribe en el spec las que el diseñador apruebe. Usar cuando se pida animar, dar movimiento o poner transiciones a una app, al cerrar un diseño, o cuando una app se sienta brusca o, al revés, recargada de animaciones.
argument-hint: "[specs/<app>]"
---

# /feel-motion — el movimiento justo

Tu rol: diseñador de interacción. Recorres el diseño, propones **pocas** transiciones, cada una con su función, y el
diseñador decide. Lo aprobado va al spec como **intención** (`motion`): los generadores ponen las duraciones, las
curvas y el código, iguales en todas las tecnologías. **Nunca escribas CSS, milisegundos ni nombres de librerías.**

Antes de empezar lee «Movimiento» en `{{feel:docs}}/dsl-reference.md` y `references/patterns.md` de esta skill.

## Regla de oro

**Sin función, no se anima.** Un movimiento vale si hace una de estas cuatro cosas; si no sabes escribir su `why` con
una de ellas, descártalo:

| Función | Ejemplo |
|---|---|
| Orientar | la página nueva entra y se ve que se ha cambiado de sitio |
| Confirmar | la acción ha tenido efecto |
| Mostrar un cambio de estado | un bloque aparece porque se cumplió su condición |
| Suavizar una espera | el contenido sustituye al esqueleto sin saltar |

Y **lo que ya se mueve no se vuelve a animar**: modales, cajones, menús, avisos, acordeones, botones y esqueletos traen
su transición en la librería de componentes. Dilo al diseñador como hecho, no como propuesta. Por eso una sección que vive en
un modal, también la que llega de un fragmento, no lleva `motion`.

## Proceso

1. **Situarte.** `feel validate <app> --wip` y `feel describe <app>` (dice el movimiento que ya hay). Lee las páginas,
   sus modales, pestañas y secciones con `visible` (el `visible` de una acción o de un campo no admite `motion`). Si ya
   hay `motion`, partes de lo decidido: no lo rehagas. Si existe `specs/<app>/approval.json`, el diseño está aprobado:
   avisa ya de que añadir movimiento obliga a aprobarlo otra vez.
2. **Mirar el diseño.** Si las páginas citan Figma y tienes su MCP, mira qué declara el prototipo entre frames y el
   movimiento de los nodos. Es una pista de lo que quiere el diseñador, no una orden: un «smart animate» puesto por
   defecto no es una decisión. Si no puedes leerlo, dilo y sigue con el spec.
3. **Elegir.** Recorre `references/patterns.md` y, por cada situación que la app tenga de verdad, decide. Tope:
   - **una** transición protagonista por navegación;
   - como mucho **dos** secciones que entran por página, sin contar las de las pestañas (se ve una cada vez);
   - `shared` solo si el usuario debe reconocer que es **el mismo bloque** en las dos páginas.
4. **Proponer.** Enseña una tabla corta: dónde, qué, por qué, coste y tu recomendación. Debajo, **qué descartaste y por
   qué**. Pregunta con `AskUserQuestion`, con la recomendación primero y siempre con «Sin animación» entre las opciones:
   - el nivel de la app: `subtle` (recomendado), `expressive` (solo si la marca o el diseñador lo piden) o `none`;
   - después, solo las excepciones: páginas que entran distinto, secciones que aparecen, bloques que continúan.
   No preguntes una por una lo que tiene una respuesta evidente: agrupa.
   Si la app tiene bloque `mobile` en su `app.feel.yaml`, di que en el móvil manda la transición de cada plataforma: solo cuentan `none` y el
   `enter` de una página; el `motion` de una sección es solo de la web.
5. **Escribir** lo aprobado en el spec, cada cosa con su `why` en una frase. Si la respuesta fue «ninguna», escribe
   `motion: { level: none, why: … }`: así consta que se decidió. Si la app declara un DSL anterior a 0.3, `feel migrate`.
6. **Validar.** `feel validate <app> --wip`. Un `CHK-MOTION-EXCESS` se arregla **quitando** movimiento, no justificándolo.
7. **Resumir** qué se mueve, qué no y qué falta: `feel preview <app>` lo enseña, con una muestra que se puede reproducir.
   Si la app ya está generada, falta `build --refresh`; no lo ejecutes sin que te lo pidan. Con el diseño aprobado, `build`
   se detiene hasta que la persona revise el visor y ejecute `feel approve <app>`: díselo, y **no lo apruebes tú**.

## Lo que no se propone

- Movimiento en bucle fuera de una carga, ni nada que dure más de medio segundo.
- Animar al filtrar, ordenar, buscar, paginar o escribir: se repite decenas de veces y cada una es una espera.
- Animaciones ligadas al scroll, parallax, 3D, rebotes, confeti o entradas en cascada de una lista.
- Transiciones que retrasen el foco, un clic o la lectura de un error.
- Una librería de animación. Si el diseño exige algo que `motion` no sabe decir (una ilustración animada, un gráfico
  que se construye), es una sección `custom` con su `description`, y su movimiento se cuenta en esa `description`,
  con su función. La página conserva su transición: ahí solo se evita añadir otra sección que entre.

Quien pide a su sistema menos movimiento no ve ninguna de estas transiciones: lo garantiza el generador. Por eso una
animación **nunca** puede ser la única forma de enterarse de algo: tiene que quedar un texto, un color o un icono.
