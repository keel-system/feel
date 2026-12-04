// Iconos de la navegación móvil. El DSL nombra el icono en Material Symbols (`navigation.icon`), que es lo que
// pinta expo-symbols en Android y en la web; en iOS hace falta su SF Symbol. Esta tabla cubre los habituales de
// una barra de pestañas o un drawer; uno que no esté va con un círculo en iOS (y su nombre tal cual en Android).

const SF = {
  account_circle: 'person.crop.circle',
  admin_panel_settings: 'checkmark.shield',
  analytics: 'chart.bar',
  bar_chart: 'chart.bar',
  calendar_month: 'calendar',
  category: 'square.grid.2x2',
  chat: 'bubble.left',
  credit_card: 'creditcard',
  dashboard: 'square.grid.2x2',
  description: 'doc.text',
  explore: 'safari',
  favorite: 'heart',
  folder: 'folder',
  group: 'person.2',
  help: 'questionmark.circle',
  home: 'house',
  info: 'info.circle',
  inventory_2: 'shippingbox',
  list: 'list.bullet',
  local_shipping: 'truck.box',
  location_on: 'mappin.and.ellipse',
  mail: 'envelope',
  map: 'map',
  menu_book: 'book',
  notifications: 'bell',
  payments: 'creditcard',
  person: 'person',
  photo: 'photo',
  receipt_long: 'list.bullet.rectangle',
  search: 'magnifyingglass',
  settings: 'gearshape',
  shopping_bag: 'bag',
  shopping_cart: 'cart',
  star: 'star',
  storefront: 'storefront'
};

/** El icono por defecto de una entrada sin `navigation.icon`. */
export const DEFAULT_ICON = 'circle';

/** `{ ios, android, web }` para el `name` de SymbolView desde el nombre de Material Symbols del diseño. */
export function symbolName(icon) {
  const material = icon ?? DEFAULT_ICON;
  return { ios: SF[material] ?? 'circle', android: material, web: material, known: Boolean(SF[material]) || material === DEFAULT_ICON };
}
