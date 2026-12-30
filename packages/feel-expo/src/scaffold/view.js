// Las piezas nativas de la vista sembrada de cada página (`platform.view` de feel-react/shared): la vista se compone
// igual que en feel-react (un componente por sección que llama a su hook y pinta su renderer de common), pero con
// React Native y Expo Router: se pulsa con onPress, se enlaza con <Link asChild>, un formulario no tiene <form> (sus
// botones reciben `submit`) y un modal con dirección propia es una pantalla aparte sobre la página.

import { modalPresentation } from '@feel-system/feel-core/gen';
import { str } from './render.js';
import { ROUTER_FILE } from './router.js';

const BUTTON = 'src/common/components/button/button.tsx';
const prop = (key) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? `.${key}` : `[${str(key)}]`);
const objKey = (key) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : str(key));
const jsxProps = (props) => Object.entries(props).map(([k, v]) => ` ${k}="${v}"`).join('');

/** Los filtros de una colección: cada uno se aplica al terminar de escribirlo o al elegirlo (sin botón de buscar). */
function filtersJsx(section, view, indent) {
  const lines = section.filters.flatMap((f) => {
    const label = `section.text.filters${prop(f.name)}.label`;
    const value = `section.filters${prop(f.name)} ?? ''`;
    const apply = (expr) => `section.setFilters({ ...section.filters, ${objKey(f.name)}: ${expr} || undefined })`;
    // Un filtro `radio` se siembra como desplegable: con radios nadie podría quitarlo una vez elegido (F141).
    if (['select', 'radio'].includes(f.widget) && Array.isArray(f.options)) {
      view.imports.add('src/common/components/form-controls/form-controls.tsx', 'Select');
      const options = `[${f.options.map((o) => `{ value: ${str(String(o.value))}, label: section.text.filters${prop(f.name)}.options${prop(String(o.value))} }`).join(', ')}]`;
      return [`<Select aria-label={${label}} value={${value}} onChange={(value) => ${apply('value')}} options={${options}} placeholder="" />`];
    }
    // Varios valores viajan separados por comas, como los escribe un enlace a la pantalla ya filtrada.
    if (f.widget === 'multiselect' && Array.isArray(f.options)) {
      view.imports.add('src/common/components/form-controls/form-controls.tsx', 'MultiSelect');
      const options = `[${f.options.map((o) => `{ value: ${str(String(o.value))}, label: section.text.filters${prop(f.name)}.options${prop(String(o.value))} }`).join(', ')}]`;
      return [`<MultiSelect aria-label={${label}} value={section.filters${prop(f.name)}?.split(',') ?? []} onChange={(values) => ${apply("values.join(',')")}} options={${options}} />`];
    }
    view.imports.add('src/common/components/form-controls/form-controls.tsx', 'Input');
    const mode = f.type === 'number' ? 'decimal' : f.type === 'date' ? 'numeric' : 'search';
    return [
      `<Input aria-label={${label}} defaultValue={${value}} inputMode="${mode}" returnKeyType="search" onSubmitEditing={(event) => ${apply('event.nativeEvent.text')}} />`
    ];
  });
  view.imports.add('react-native', 'View');
  return ['<View className="gap-3">', ...lines.map((l) => `  ${l}`), '</View>'].map((l) => indent + l).join('\n');
}

export const EXPO_VIEW = {
  press: 'onPress',
  link(view, target, props, label) {
    view.imports.add(ROUTER_FILE, 'Link');
    view.imports.add(ROUTER_FILE, 'hrefOf');
    view.imports.add(BUTTON, 'Button');
    return [`<Link href={hrefOf(${target})} asChild>`, `  <Button${jsxProps(props)}>`, `    ${label}`, '  </Button>', '</Link>'];
  },
  external(view, href, props, label) {
    // Expo Router abre una dirección externa en el navegador del teléfono.
    view.imports.add(ROUTER_FILE, 'Link');
    view.imports.add('expo-router', 'Href', { type: true });
    view.imports.add(BUTTON, 'Button');
    return [`<Link href={${href} as Href} asChild>`, `  <Button${jsxProps(props)}>`, `    ${label}`, '  </Button>', '</Link>'];
  },
  submit: (attrs, loading) => `<Button${attrs} loading={${loading}} onPress={submit}>`,
  formActions: (buttons) => `actions={(submit) => (\n${buttons}\n      )}`,
  rowLink(view) {
    view.imports.add(ROUTER_FILE, 'Link');
    view.imports.add('react-native', 'Pressable');
    view.imports.add(ROUTER_FILE, 'hrefOf');
    return 'rowLink={(row, content) => (\n        <Link href={hrefOf(section.rowLink(row))} asChild>\n          <Pressable>{content}</Pressable>\n        </Link>\n      )}';
  },
  filters: filtersJsx,
  /** En la pantalla: centrado, u hoja desde abajo para un sheet o un drawer (D11: modals[].mobile.presentation). */
  overlay(modal) {
    return { tag: 'Modal', extra: modalPresentation(modal) === 'modal' ? '' : ' position="bottom"', file: 'src/common/components/modal/modal.tsx' };
  },
  routedModalsInPage: false,
  page({ title, body, view }) {
    view.imports.add('react-native', 'ScrollView');
    view.imports.add('react-native', 'Text');
    return `    <ScrollView className="flex-1 bg-base-100" contentContainerClassName="gap-6 p-4">
      <Text role="heading" aria-level={1} className="text-2xl font-bold text-base-content">
        {${title}}
      </Text>
${body}    </ScrollView>`;
  },
  /** Cada modal con route es una pantalla (su ruta la presenta como modal o como hoja): se cierra volviendo atrás. */
  modalScreens(view, screens, { page, ctx }) {
    if (!screens.length) return '';
    view.imports.add('react-native', 'ScrollView');
    return screens
      .map(({ modal, body }) => {
        const usesClose = body.some((line) => line.includes('close={close}'));
        if (usesClose) view.imports.add(ROUTER_FILE, 'useCloseScreen');
        const pagePattern = ctx.platform.router.routeId(page);
        return `
/** Modal "${modal.id}" (its own address: ${modal.route}): a screen over the page; its route sets how it is presented. */
export function ${modalScreenComponent(modal)}() {
${usesClose ? `  const close = useCloseScreen(${str(pagePattern)});\n` : ''}  return (
    <ScrollView className="flex-1 bg-base-100" contentContainerClassName="gap-6 p-4">
${body.join('\n')}
    </ScrollView>
  );
}
`;
      })
      .join('');
  },
  generator: 'feel-expo'
};

/** El componente de la pantalla de un modal con route: PreviewModalScreen. */
export const modalScreenComponent = (modal) => `${modal.id.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase())}ModalScreen`;
