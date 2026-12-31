// Uso: node packages/feel-react/fixtures/probes/make-forms-edge.mjs <carpeta temporal>; después se copian specs/ y contracts/ a
// fixtures/workspace (las sondas se cambian con la CLI, como pide CLAUDE.md).
// Monta la sonda forms-edge con la CLI de feel en un workspace temporal (argv[2]).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const require = createRequire(`${REPO}/packages/feel-react/package.json`);
const YAML = require('yaml');
const FEEL = `${REPO}/packages/feel-core/src/cli.js`;
const ws = path.resolve(process.argv[2]);
const APP = 'forms-edge';

const feel = (...args) => {
  const r = spawnSync(process.execPath, [FEEL, ...args], { cwd: ws, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  console.log(`$ feel ${args.join(' ')} → ${r.status}`);
  if (r.status !== 0) { console.log(r.stdout + r.stderr); process.exit(1); }
  return r.stdout;
};
const file = (rel) => path.join(ws, 'specs', APP, rel);
const edit = (rel, fn) => {
  const data = YAML.parse(fs.readFileSync(file(rel), 'utf8'));
  fn(data);
  fs.writeFileSync(file(rel), YAML.stringify(data, { lineWidth: 120 }));
};

fs.rmSync(ws, { recursive: true, force: true });
fs.mkdirSync(ws, { recursive: true });
feel('init');
feel('new', APP, '--title', 'Forms edge');
feel('add', 'module', 'people', '--app', APP);
feel('add', 'page', 'people/directory', '--app', APP, '--route', '/', '--title', 'Personas', '--figma', 'https://www.figma.com/design/probe/forms-edge?node-id=1-1');
feel('add', 'page', 'people/sign-up', '--app', APP, '--route', '/sign-up', '--title', 'Alta', '--figma', 'https://www.figma.com/design/probe/forms-edge?node-id=2-1');
edit('layouts/main.layout.feel.yaml', (l) => { l.status = 'ready'; });

edit('app.feel.yaml', (a) => {
  a.app.description = 'Sonda: todos los widgets, tipos, validaciones, formatos y condiciones de un formulario y una colección.';
  a.routing = { ...(a.routing ?? {}), layout: 'main', home: 'people/directory' };
});
edit('modules/people/module.feel.yaml', (m) => {
  m.title = 'Personas';
  m.access = 'public';
  m.navigation = { label: 'Personas', order: 10, page: 'directory' };
});

const formFields = [
  { name: 'fullName', label: 'Nombre completo', widget: 'input', required: true, placeholder: 'Ana García', help: 'Como aparece en tu documento.', validation: { minLength: 3, maxLength: 80 } },
  { name: 'phone', label: 'Teléfono', widget: 'input', type: 'tel', validation: { pattern: '^[0-9+ ]{6,20}$', message: 'Solo números, espacios y +' } },
  { name: 'website', label: 'Web', widget: 'input', type: 'url' },
  { name: 'searchAlias', label: 'Alias de búsqueda', widget: 'input', type: 'search' },
  { name: 'birthDate', label: 'Fecha de nacimiento', widget: 'input', type: 'date' },
  { name: 'meetingAt', label: 'Cita', widget: 'input', type: 'datetime' },
  { name: 'wakeUp', label: 'Hora de despertar', widget: 'input', type: 'time' },
  { name: 'favoriteColor', label: 'Color favorito', widget: 'input', type: 'color', default: '#336699' },
  { name: 'password', label: 'Contraseña', widget: 'input', type: 'password', required: true, validation: { minLength: 8 } },
  { name: 'passwordRepeat', label: 'Repite la contraseña', widget: 'input', type: 'password', required: true, validation: { match: 'password', message: 'Las contraseñas no coinciden' } },
  { name: 'kind', label: 'Tipo', widget: 'radio', required: true, options: [{ value: 'person', label: 'Particular' }, { value: 'business', label: 'Empresa' }, { value: 'public', label: 'Administración' }] },
  { name: 'vatId', label: 'CIF', widget: 'input', visible: { when: 'form.kind', in: ['business', 'public'] }, required: { when: 'form.kind', eq: 'business' } },
  { name: 'newsletter', label: 'Recibir novedades', widget: 'toggle', default: true },
  { name: 'frequency', label: 'Frecuencia', widget: 'select', options: [{ value: 'weekly', label: 'Semanal' }, { value: 'monthly', label: 'Mensual' }], disabled: { not: { when: 'form.newsletter', eq: true } } },
  { name: 'nickname', label: 'Apodo', widget: 'input', readonly: { all: [{ when: 'form.kind', eq: 'person' }, { when: 'form.newsletter', eq: false }] } },
  { name: 'budget', label: 'Presupuesto', widget: 'range', default: 50, validation: { min: 0, max: 100 } },
  { name: 'satisfaction', label: 'Satisfacción', widget: 'rating' },
  { name: 'source', label: 'Origen', widget: 'hidden', default: 'web' },
  { name: 'referralCode', label: 'Código de invitación', widget: 'input', readonly: true, default: 'WELCOME' },
  { name: 'legacyId', label: 'Id antiguo', widget: 'input', disabled: true },
  { name: 'terms', label: 'Acepto las condiciones', widget: 'checkbox', required: true }
];

edit('modules/people/pages/sign-up.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.sections = [{
    id: 'profile-form',
    type: 'form',
    title: 'Tus datos',
    needs: { service: 'people', description: 'Dar de alta una persona', input: formFields.map((f) => f.name), output: ['id'] },
    fields: formFields,
    actions: [
      { label: 'Registrarme', kind: 'submit', style: 'btn-primary' },
      { label: 'Volver', kind: 'navigate', to: 'people/directory', style: 'btn-ghost' }
    ],
    on: { success: { toast: 'Alta completada', navigate: 'people/directory' }, error: { alert: 'No se pudo completar el alta' } }
  }];
});

edit('modules/people/pages/directory.page.feel.yaml', (p) => {
  p.status = 'ready';
  p.params = [{ name: 'view', in: 'query' }];
  p.sections = [
    {
      id: 'people',
      type: 'table',
      title: 'Directorio',
      needs: { service: 'people', description: 'Listar las personas', output: ['id', 'fullName', 'email', 'website', 'avatar', 'completion', 'birthDate', 'meetingAt', 'status', 'active', 'score'] },
      loading: 'skeleton',
      pagination: 'none',
      selection: 'single',
      empty: 'Nadie todavía',
      columns: [
        { field: 'fullName', label: 'Nombre' },
        { field: 'email', label: 'Email', format: 'email' },
        { field: 'website', label: 'Web', format: 'link' },
        { field: 'avatar', label: 'Foto', format: 'image', align: 'center' },
        { field: 'completion', label: 'Perfil', format: 'percent', align: 'end' },
        { field: 'score', label: 'Puntos', format: 'number', align: 'end' },
        { field: 'birthDate', label: 'Nacimiento', format: 'date' },
        { field: 'meetingAt', label: 'Cita', format: 'datetime', visible: { when: 'query.view', eq: 'full' } },
        { field: 'status', label: 'Estado', format: 'badge', align: 'start' },
        { field: 'active', label: 'Activa', format: 'boolean' }
      ],
      bulkActions: [{ label: 'Enviar invitación', kind: 'custom', description: 'Abre el cliente de correo con la invitación para la persona elegida.' }],
      actions: [{ label: 'Nueva persona', kind: 'navigate', to: 'people/sign-up', style: 'btn-primary' }]
    },
    {
      id: 'team',
      type: 'cards',
      title: 'Equipo destacado',
      // Lo que se lee en el visor, no un texto de la pantalla (F75); filtros de opciones, uno de varios valores (F76, F81);
      // un dato con formato junto a otro sin él (F77).
      description: 'Rejilla de tarjetas con las personas del mes.',
      // Lo que solo se cuenta en prosa llega a la vista como un TODO (F111).
      notes: 'Al pasar el puntero, la foto de la tarjeta se agranda.',
      needs: { service: 'people', description: 'Personas destacadas', input: ['area', 'since'], output: ['id', 'fullName', 'role', 'avatar', 'office', 'joinedAt'] },
      filters: [
        { name: 'area', label: 'Área', widget: 'multiselect', options: [{ value: 'design', label: 'Diseño' }, { value: 'data', label: 'Datos' }] },
        { name: 'since', label: 'Antigüedad', widget: 'select', default: 'any', options: [{ value: 'any', label: 'Cualquiera' }, { value: 'year', label: 'Más de un año' }] }
      ],
      loading: 'spinner',
      item: { title: 'fullName', subtitle: 'role', image: 'avatar', meta: ['office', { field: 'joinedAt', format: 'date' }] },
      empty: 'Sin destacados'
    },
    {
      // Un éxito que no deja nada a la vista (on.success: {}): la aceptación comprueba que la operación llegó al
      // servidor, no un aviso que nadie emite (F20, offering).
      id: 'newsletter',
      type: 'form',
      title: 'Boletín',
      needs: { service: 'people', description: 'Apuntarse al boletín', input: ['email'], output: ['id'] },
      fields: [{ name: 'email', label: 'Email del boletín', widget: 'input', type: 'email', required: true }],
      actions: [{ label: 'Apuntarme', kind: 'submit', style: 'btn-primary' }],
      on: { success: { reset: true }, error: { alert: 'No pudimos apuntarte' } }
    }
  ];
});

feel('contract', 'fake', 'people', '--app', APP);
console.log(feel('validate', APP, '--ready'));
