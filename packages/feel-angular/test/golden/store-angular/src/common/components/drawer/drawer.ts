import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type ElementRef, type TemplateRef, afterRenderEffect, computed, contentChild, input, output, viewChild } from '@angular/core';
import { uniqueId } from '../../lib/id';
import { messages } from '../../messages';
import { Button } from '../button/button';
import { type DrawerVariants, drawerVariants } from './drawer.variants';

/** A side panel over the page: a native <dialog> (focus trap, Escape, its close button and the backdrop close it). Buttons go in `<ng-template #actions>`. */
@Component({
  selector: 'app-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, NgTemplateOutlet],
  host: { class: 'contents' },
  template: `
    <dialog #dialog [class]="classes()" [attr.aria-labelledby]="heading() ? titleId : null" (close)="closed.emit()">
      <div class="modal-box flex h-full max-h-screen w-full max-w-md flex-col rounded-none relative">
        @if (heading()) {
          <h2 [id]="titleId" class="pe-8 text-lg font-semibold">{{ heading() }}</h2>
        }
        <div class="flex-1 overflow-y-auto py-4"><ng-content /></div>
        @if (actions(); as actions) {
          <div class="modal-action"><ng-container [ngTemplateOutlet]="actions" /></div>
        }
        <!-- Last in the dialog, so the focus still starts at its content; the corner is only where it is drawn. -->
        <form method="dialog" class="absolute end-2 top-2">
          <button appButton type="submit" variant="ghost" size="sm" shape="circle" [attr.aria-label]="messages.close">
            <svg aria-hidden="true" viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </form>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button type="submit">{{ messages.close }}</button>
      </form>
    </dialog>
  `,
})
export class Drawer {
  readonly open = input.required<boolean>();
  readonly heading = input<string>();
  readonly side = input<DrawerVariants['side']>();
  /** It was closed: Escape, the close button, the backdrop or `open` turned false. */
  readonly closed = output();

  protected readonly messages = messages;
  protected readonly titleId = uniqueId('drawer');
  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
  protected readonly classes = computed(() => drawerVariants({ side: this.side() }));
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // Once its content is rendered: the browser focuses its first control when it opens.
    afterRenderEffect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.open() && !dialog.open) dialog.showModal();
      if (!this.open() && dialog.open) dialog.close();
    });
  }
}
