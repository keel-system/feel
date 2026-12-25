import { ChangeDetectionStrategy, Component, Directive, booleanAttribute, computed, input } from '@angular/core';
import { type ButtonVariants, buttonVariants } from './button.variants';

/** `<button appButton variant="primary" (click)="save()">Save</button>`. */
@Component({
  selector: 'button[appButton]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'classes()',
    '[type]': 'type()',
    '[disabled]': 'disabled() || loading()',
    '[attr.aria-busy]': 'loading() || null',
  },
  template: `
    @if (loading()) {
      <span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
    }
    <ng-content />
  `,
})
export class Button {
  readonly variant = input<ButtonVariants['variant']>();
  readonly appearance = input<ButtonVariants['appearance']>();
  readonly size = input<ButtonVariants['size']>();
  readonly shape = input<ButtonVariants['shape']>();
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly disabled = input(false, { transform: booleanAttribute });
  /** Shows a spinner and disables the button (a mutation in flight). */
  readonly loading = input(false, { transform: booleanAttribute });

  protected readonly classes = computed(() =>
    buttonVariants({ variant: this.variant(), appearance: this.appearance(), size: this.size(), shape: this.shape() }),
  );
}

/** A link that looks like a button: `<a appButton variant="primary" [routerLink]="action.link">…</a>`. */
@Directive({ selector: 'a[appButton]', host: { '[class]': 'classes()' } })
export class ButtonLink {
  readonly variant = input<ButtonVariants['variant']>();
  readonly appearance = input<ButtonVariants['appearance']>();
  readonly size = input<ButtonVariants['size']>();
  readonly shape = input<ButtonVariants['shape']>();

  protected readonly classes = computed(() =>
    buttonVariants({ variant: this.variant(), appearance: this.appearance(), size: this.size(), shape: this.shape() }),
  );
}
