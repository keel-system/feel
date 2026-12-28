import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink, type UrlTree } from '@angular/router';
import { slotsOf } from '../../lib/item-slots';
import type { RowTemplate } from '../../lib/row-slot';
import { messages } from '../../messages';
import type { ItemSlots } from '../../sections/section-types';
import { Badge } from '../badge/badge';
import { Card } from '../card/card';
import { EmptyState } from '../empty-state/empty-state';
import { type CardGridVariants, cardGridVariants } from './card-grid.variants';

@Component({
  selector: 'app-card-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge, Card, EmptyState, NgTemplateOutlet, RouterLink],
  host: { class: 'contents' },
  template: `
    @if (rows().length === 0) {
      <app-empty-state [message]="empty() ?? messages.empty" />
    } @else {
      <div [class]="classes()">
        @for (row of rows(); track rowKey()(row)) {
          @let slots = slotsOf(item(), row);
          <article appCard [class.relative]="rowLink()" [image]="slots.image ? { src: slots.image, alt: slots.title } : null">
            <ng-template #title>
              @if (rowLink(); as link) {
                <a
                    [class]="item().titleHidden ? 'absolute inset-0' : 'link link-hover after:absolute after:inset-0'"
                    [routerLink]="link(row)"
                    ><span [class.sr-only]="item().titleHidden">{{ slots.title }}</span></a
                  >
              } @else {
                <span [class.sr-only]="item().titleHidden">{{ slots.title }}</span>
              }
            </ng-template>
            @if (item().subtitle) {
              <p class="text-base-content/70">{{ slots.subtitle }}</p>
            }
            @if (item().meta?.length) {
              <p class="text-sm text-base-content/60">{{ slots.meta }}</p>
            }
            @if (item().badge) {
              <span appBadge class="self-start">{{ slots.badge }}</span>
            }
            @if (rowActions(); as actions) {
              <div class="card-actions justify-end">
                <div class="relative z-10 flex gap-2">
                  <ng-container [ngTemplateOutlet]="actions" [ngTemplateOutletContext]="{ $implicit: row }" />
                </div>
              </div>
            }
          </article>
        }
      </div>
    }
  `,
})
export class CardGrid<Row extends object> {
  readonly item = input.required<ItemSlots>();
  readonly rows = input.required<readonly Row[]>();
  readonly rowKey = input.required<(row: Row) => string>();
  /** Buttons of each card (rowActions). */
  readonly rowActions = input<RowTemplate<Row>>();
  /** Where a card leads (rowLink): its title is a link that stretches over the whole card. */
  readonly rowLink = input<(row: Row) => UrlTree>();
  readonly empty = input<string>();
  readonly columns = input<CardGridVariants['columns']>();

  protected readonly messages = messages;
  protected readonly slotsOf = slotsOf;
  protected readonly classes = computed(() => cardGridVariants({ columns: this.columns() }));
}
