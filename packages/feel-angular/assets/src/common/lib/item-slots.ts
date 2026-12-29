import type { ItemSlots } from '../sections/section-types';
import { metaTexts } from './format';
import { fieldValue, textOf } from './record';

/** The texts of an item of a list or of a card grid, from the fields the design gives to each slot. */
export function slotsOf(item: ItemSlots, row: object): { title: string; subtitle: string; image: string; badge: string; meta: string } {
  const text = (field: string | undefined) => (field ? textOf(fieldValue(row, field)) : '');
  return {
    title: text(item.title),
    subtitle: text(item.subtitle),
    image: text(item.image),
    badge: text(item.badge),
    meta: metaTexts(row, item.meta).join(' · '),
  };
}
