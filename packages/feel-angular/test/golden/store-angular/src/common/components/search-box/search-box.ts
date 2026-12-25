import { ChangeDetectionStrategy, Component, computed, effect, input, linkedSignal, output, untracked } from '@angular/core';
import { type SearchBoxVariants, searchBoxVariants } from './search-box.variants';

export interface SearchBoxConfig {
  value: string;
  label: string;
  placeholder?: string;
  live?: boolean;
  onSearch: (term: string) => void;
}

/** A search box (role=searchbox) over a collection. */
@Component({
  selector: 'app-search-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <form role="search" (submit)="$event.preventDefault(); send()">
      <label [class]="classes()">
        <input
          #box
          type="search"
          class="grow"
          [attr.aria-label]="label()"
          [attr.placeholder]="placeholder() || null"
          [value]="term()"
          (input)="term.set(box.value)"
        />
      </label>
    </form>
  `,
})
export class SearchBox {
  /** What is searched now (it lives in the URL). */
  readonly value = input.required<string>();
  /** Accessible name of the box. */
  readonly label = input.required<string>();
  readonly placeholder = input<string>();
  /** Search while typing, once it pauses; otherwise on Enter. */
  readonly live = input(false);
  readonly size = input<SearchBoxVariants['size']>();
  readonly searched = output<string>();

  /** What was asked last: the address answers with it, and what is typed meanwhile must stay. */
  private sent: string | null = null;
  protected readonly term = linkedSignal<string, string>({
    source: this.value,
    computation: (value, previous) => (previous && value === this.sent ? previous.value : value),
  });
  protected readonly classes = computed(() => searchBoxVariants({ size: this.size() }));

  constructor() {
    effect((onCleanup) => {
      this.term();
      if (!this.live()) return;
      const timer = setTimeout(() => this.send(), 300);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected send(): void {
    const term = untracked(this.term).trim();
    if (term === untracked(this.value)) return;
    this.sent = term;
    this.searched.emit(term);
  }
}
