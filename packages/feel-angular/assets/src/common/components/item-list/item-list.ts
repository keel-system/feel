import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink, type UrlTree } from '@angular/router';
import { slotsOf } from '../../lib/item-slots';
import type { RowTemplate } from '../../lib/row-slot';
import { messages } from '../../messages';
import type { ItemSlots } from '../../sections/section-types';
import { Badge } from '../badge/badge';
import { EmptyState } from '../empty-state/empty-state';
import { type ItemListVariants, itemListVariants } from './item-list.variants';

@Component({
  selector: 'app-item-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge, EmptyState, NgTemplateOutlet, RouterLink],
  host: { class: 'contents' },
  template: `
    @if (rows().length === 0) {
      <app-empty-state [message]="empty() ?? messages.empty" />
    } @else {
      <ul [class]="classes()">
        @for (row of rows(); track rowKey()(row)) {
          @let slots = slotsOf(item(), row);
          <li class="list-row items-center" [class.relative]="rowLink()">
            @if (slots.image) {
              <img class="size-10 rounded-box object-cover" [src]="slots.image" alt="" />
            }
            <div class="list-col-grow">
              <p class="font-medium">
                @if (rowLink(); as link) {
                  <a
                    [class]="item().titleHidden ? 'absolute inset-0' : 'link link-hover after:absolute after:inset-0'"
                    [routerLink]="link(row)"
                    ><span [class.sr-only]="item().titleHidden">{{ slots.title }}</span></a
                  >
                } @else {
                  <span [class.sr-only]="item().titleHidden">{{ slots.title }}</span>
                }
              </p>
              @if (item().subtitle) {
                <p class="text-sm text-base-content/70">{{ slots.subtitle }}</p>
              }
              @if (item().meta?.length) {
                <p class="text-xs text-base-content/60">{{ slots.meta }}</p>
              }
            </div>
            @if (item().badge) {
              <span appBadge>{{ slots.badge }}</span>
            }
            @if (rowActions(); as actions) {
              <div class="relative z-10 flex gap-2">
                <ng-container [ngTemplateOutlet]="actions" [ngTemplateOutletContext]="{ $implicit: row }" />
              </div>
            }
          </li>
        }
      </ul>
    }
  `,
})
export class ItemList<Row extends object> {
  readonly item = input.required<ItemSlots>();
  readonly rows = input.required<readonly Row[]>();
  readonly rowKey = input.required<(row: Row) => string>();
  /** Buttons of each item (rowActions). */
  readonly rowActions = input<RowTemplate<Row>>();
  /** Where an item leads (rowLink): its title is a link that stretches over the whole item. */
  readonly rowLink = input<(row: Row) => UrlTree>();
  readonly empty = input<string>();
  readonly appearance = input<ItemListVariants['appearance']>();

  protected readonly messages = messages;
  protected readonly slotsOf = slotsOf;
  protected readonly classes = computed(() => itemListVariants({ appearance: this.appearance() }));
}
