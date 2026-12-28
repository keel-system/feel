// Aceptación en el teléfono: los mismos casos de `acceptancePlan` como flujos de Maestro (YAML), que tocan la app
// instalada en un emulador o en la nube igual que lo haría una persona: por el texto que se ve y por la etiqueta
// accesible (en Android, contentDescription; en iOS, accessibilityLabel). Neutral: no sabe con qué se hizo la app;
// el generador da cómo se abre una dirección (su esquema de enlaces), su id y los textos de sus componentes.
//
// Un teléfono no tiene dirección que mirar ni título de pestaña: esos pasos se omiten. Los casos que piden algo que
// Maestro no hace igual en Android e iOS (recargar, el botón atrás, la red, el reloj, descargas, archivos, eventos de
// analítica, flags o el idioma) quedan para la aceptación web y se listan en el índice (`maestroFlows().skipped`).
// Entrar con una sesión es entrar de verdad: el formulario de `routing.login` con el usuario que el servidor de mocks
// devuelve (`/__feel/session`), sin tocar el almacenamiento de la app.

import { MOCKS_PORT, acceptancePlan } from './acceptance.js';

export const MAESTRO_DIR = '.maestro';

/** Texto como expresión regular exacta (los selectores de Maestro son regex). */
const exact = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const yamlString = (text) => JSON.stringify(String(text));

/** Un mensaje de la ejecución: lo que se omite de un caso y por qué. */
class Untranslatable extends Error {}
const skip = (why) => {
  throw new Untranslatable(why);
};

/** Escenario o sesión del servidor de mocks, con el script común. */
const mocksCall = (action, body = null) => [`- runScript:`, `    file: ../scripts/mocks.js`, `    env:`, `      ACTION: ${action}`, ...(body ? [`      BODY: ${yamlString(JSON.stringify(body))}`] : [])];

// Ni assertVisible ni tapOn desplazan la pantalla: lo que se busca se trae a la vista primero (de arriba abajo, en el
// orden en que leen los casos).
const onScreen = (selector) => ['- scrollUntilVisible:', `    element: ${selector}`, '    timeout: 10000'];
const tapOnScreen = (selector) => [...onScreen(selector), `- tapOn: ${selector}`];
const tap = (text) => tapOnScreen(yamlString(exact(text)));
const visible = (text) => onScreen(yamlString(exact(text)));
const hidden = (text) => [`- assertNotVisible: ${yamlString(exact(text))}`];

/** Los comandos de un paso; `[]`: no tiene equivalente y no hace falta (una dirección, un título). */
function stepCommands(step, { link, labels }) {
  const label = (key) => labels[key] ?? skip(`falta el texto «${key}»`);
  if (step.goto) return [`- openLink: ${yamlString(link(step.goto))}`, '- waitForAnimationToEnd'];
  if (step.path || step.notPath || step.query || step.title !== undefined || step.lang || step.tabSelected || step.sorted || step.emptyField) return [];
  if (step.heading) return visible(step.heading);
  if (step.noHeading) return hidden(step.noHeading);
  if (step.text !== undefined) return visible(step.text);
  if (step.cell) return visible(step.cell);
  if (step.columnheader) return visible(step.columnheader);
  if (step.noColumnheader) return hidden(step.noColumnheader);
  if (step.firstRow) return visible(step.firstRow);
  if (step.field) return visible(step.field);
  if (step.group) return visible(step.group);
  if (step.noGroup || step.hiddenField) return hidden(step.noGroup ?? step.hiddenField);
  if (step.disabledField || step.enabledField) {
    const text = yamlString(exact(step.disabledField ?? step.enabledField));
    return [...onScreen(text), '- assertVisible:', `    text: ${text}`, `    enabled: ${Boolean(step.enabledField)}`];
  }
  if (step.action) return visible(step.action);
  if (step.tab) return visible(step.tab);
  if (step.selectTab) return tap(step.selectTab);
  // Una acción con insignia se llama como su etiqueta seguida del número (si no es 0).
  if (step.press) return step.badged ? tapOnScreen(yamlString(`${exact(step.press)}( ?\\d+)?`)) : tap(step.press);
  if (step.badge) return onScreen(yamlString(`${exact(step.badge)} ?${step.count}`));
  if (step.openRow) return tap(step.openRow);
  if (step.sortBy) return tap(step.sortBy);
  if (step.selectRow) return tap(`${label('selectRow')} ${step.selectRow}`);
  if (step.columnsMenu) return tap(label('columns'));
  if (step.toggleColumn) return tap(step.toggleColumn);
  if (step.nextPage || step.nextStep) return tap(label('next'));
  if (step.scrollEnd) return tap(label('loadMore'));
  if (step.search !== undefined) return [...tap(step.label ?? label('search')), `- inputText: ${yamlString(step.search)}`, ...(step.submit ? ['- pressKey: Enter'] : [])];
  if (step.clear) return [...tap(step.clear), '- eraseText'];
  if (step.fill) {
    if (step.kind === 'option') return [...tap(step.fill), ...tap(step.option ?? step.value)];
    if (step.kind === 'check') return tap(step.fill);
    if (step.kind === 'range') return [...tap(step.fill), `- inputText: ${yamlString(step.value)}`, ...tap(`${step.fill} ${label('until')}`), `- inputText: ${yamlString(step.to)}`, '- hideKeyboard'];
    if (step.kind === 'file') skip(`«${step.fill}» elige un archivo del teléfono`);
    if (step.kind === 'select' || step.kind === 'next' || step.kind === 'search') skip(`elegir en «${step.fill}» depende de las opciones que haya`);
    return [...tap(step.fill), `- inputText: ${yamlString(step.value)}`, ...(step.submit ? ['- pressKey: Enter'] : ['- hideKeyboard'])];
  }
  if ('toast' in step) return step.toast ? visible(step.toast) : skip('un aviso sin texto');
  if ('alert' in step) return step.alert ? visible(step.alert) : skip('un error sin texto');
  if ('dialog' in step) return step.dialog ? visible(step.dialog) : skip('un diálogo sin título');
  if ('confirm' in step) return [...(step.dialogTitle ? visible(step.dialogTitle) : []), ...(step.confirm ? visible(step.confirm) : []), ...tap(step.button ?? label('confirm'))];
  if (step.gone) return hidden(step.gone);
  if (step.addRow || step.removeRow) skip('las filas de un repeater se pulsan dentro de su grupo');
  if (step.invalid) skip('un campo inválido no se ve en su etiqueta');
  if (step.dialogClosed) skip('un diálogo cerrado sin nombre');
  if (step.back) skip('atrás: solo Android tiene botón');
  if (step.reload) skip('recargar la app');
  if (step.offline || step.online || 'offlineNotice' in step) skip('la red del dispositivo');
  if (step.clock || step.refetch) skip('el reloj o los eventos del servidor');
  if (step.download) skip('una descarga');
  if (step.tracked) skip('los eventos de analítica');
  if (step.chooseLocale) skip('el idioma del teléfono');
  if (step.crumb || step.openCrumb) skip('las migas');
  skip(`paso sin equivalente: ${Object.keys(step).join(', ')}`);
}

/**
 * Los pasos de entrar con el formulario de `routing.login`: los de su caso que se envía bien (rellenar y pulsar),
 * sin la comprobación del final. null si la app no tiene login.
 */
function loginSteps(model, plans) {
  const login = model.routing.login ? plans.find((plan) => plan.page === model.routing.login) : null;
  const sent = login?.cases.find((c) => !c.web && !c.signIn && !c.mocks.length && c.steps.some((s) => s.fill) && c.steps.some((s) => s.press));
  if (!sent) return null;
  const last = sent.steps.findLastIndex((s) => s.press);
  return sent.steps.slice(0, last + 1);
}

/** Un caso como flujo: `null` y el motivo si no se puede escribir en Maestro. */
function caseFlow(c, ctx) {
  try {
    if (c.features) skip('flags');
    const lines = ['- launchApp:', '    clearState: true', ...mocksCall('reset')];
    for (const m of c.mocks) lines.push(...mocksCall('scenario', m));
    if (c.session) lines.push(...mocksCall('session', c.session));
    if (c.signIn) {
      if (!ctx.login) skip('entrar con una sesión sin página de login');
      lines.push(...mocksCall('session', c.signIn));
      for (const step of ctx.login) lines.push(...stepCommands(step, ctx));
      lines.push('- waitForAnimationToEnd');
    }
    for (const step of c.steps.filter((s) => !s.web)) lines.push(...stepCommands(step, ctx));
    return { lines };
  } catch (error) {
    if (error instanceof Untranslatable) return { skipped: error.message };
    throw error;
  }
}

const slug = (text) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

const MOCKS_SCRIPT = `// The stateful mock server of the acceptance (npm run mocks): reset it, force an operation's state or set the user
// it answers for the session. This script runs inside Maestro, on the computer that drives the device (not on the
// device): the mock server is on localhost there. MOCKS_URL changes it (\`maestro test -e MOCKS_URL=http://… .maestro\`).
var base = typeof MOCKS_URL !== 'undefined' && MOCKS_URL ? MOCKS_URL : 'http://localhost:${MOCKS_PORT}';
var paths = { reset: '/__feel/reset', scenario: '/__feel/scenario', session: '/__feel/session' };
var response = http.post(base + paths[ACTION], { body: typeof BODY !== 'undefined' ? BODY : '' });
if (!response.ok) throw new Error('mock server: ' + ACTION + ' answered ' + response.status);
`;

/**
 * Los flujos de Maestro de la app: uno por caso traducible en `.maestro/<módulo>/<página>/`, el script del servidor
 * de mocks y la configuración del espacio. `appId`: el id de la app instalada; `link(path)`: el enlace que abre una
 * dirección; `labels`: los textos de los componentes comunes (confirm, next, search…); `header`: comentario YAML
 * de propiedad. Devuelve `{ files, skipped }`, con los casos que se quedan en la aceptación web y por qué.
 */
export function maestroFlows(model, { appId, link, labels = {}, header = '' }) {
  const plans = acceptancePlan(model);
  const ctx = { link, labels, login: loginSteps(model, plans) };
  const files = [];
  const skipped = [];
  for (const plan of plans) {
    let n = 0;
    for (const c of plan.cases.filter((x) => !x.web)) {
      const flow = caseFlow(c, ctx);
      if (flow.skipped) {
        skipped.push({ page: plan.page, case: c.title, why: flow.skipped });
        continue;
      }
      n += 1;
      const name = `${String(n).padStart(2, '0')}-${slug(c.title)}`;
      files.push({
        path: `${MAESTRO_DIR}/${plan.module}/${plan.name}/${name}.yaml`,
        content: `${header}# ${plan.page}: ${c.title}\nappId: ${appId}\nname: ${yamlString(`${plan.page} › ${c.title}`)}\ntags:\n  - ${plan.module}\n---\n${flow.lines.join('\n')}\n`
      });
    }
  }
  files.push({ path: `${MAESTRO_DIR}/scripts/mocks.js`, content: `${header.replace(/^#/gm, '//')}${MOCKS_SCRIPT}` });
  files.push({
    path: `${MAESTRO_DIR}/config.yaml`,
    content: `${header}# Every flow under .maestro/, one case each, one after another (the mock server state is shared).\nflows:\n  - "*/*/*"\nexecutionOrder:\n  continueOnFailure: true\n`
  });
  return { files, skipped };
}
