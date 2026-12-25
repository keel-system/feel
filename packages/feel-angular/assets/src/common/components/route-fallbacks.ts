import { ChangeDetectionStrategy, Component } from '@angular/core';
import { messages } from '../messages';

@Component({
  selector: 'app-pending-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div class="flex justify-center p-8" role="status" aria-live="polite">
      <span class="loading loading-spinner loading-lg"></span>
      <span class="sr-only">{{ messages.loading }}</span>
    </div>
  `,
})
export class PendingView {
  protected readonly messages = messages;
}

@Component({
  selector: 'app-error-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div role="alert" class="alert alert-error m-4">
      <span>{{ messages.error }}</span>
      <button type="button" class="btn btn-sm" (click)="retry()">{{ messages.retry }}</button>
    </div>
  `,
})
export class ErrorView {
  protected readonly messages = messages;

  /** The address is still the one that failed: loading it again tries everything, also a chunk that did not arrive. */
  protected retry(): void {
    window.location.reload();
  }
}

@Component({
  selector: 'app-not-found-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div class="hero min-h-96">
      <div class="hero-content text-center">
        <h1 class="text-2xl font-bold">{{ messages.notFound }}</h1>
      </div>
    </div>
  `,
})
export class NotFoundView {
  protected readonly messages = messages;
}
