import { Directive, computed, input } from '@angular/core';
import { type BadgeVariants, badgeVariants } from './badge.variants';

/** `<span appBadge tone="success">Active</span>`. */
@Directive({ selector: 'span[appBadge]', host: { '[class]': 'classes()' } })
export class Badge {
  readonly tone = input<BadgeVariants['tone']>();
  readonly appearance = input<BadgeVariants['appearance']>();
  readonly size = input<BadgeVariants['size']>();

  protected readonly classes = computed(() => badgeVariants({ tone: this.tone(), appearance: this.appearance(), size: this.size() }));
}
