import { type Signal, computed } from '@angular/core';

/** The part of a query a section needs to say that it is loading, that it failed and to try again. */
interface Loadable {
  data: Signal<unknown>;
  error: Signal<unknown>;
  refetch: () => Promise<unknown>;
}

/** How the reads of a section are doing. While its view is undefined and nothing failed, it is loading. */
export interface SectionLoad {
  /** The failure of a read that has nothing to show; null while it loads or once it has data. */
  error: Signal<unknown>;
  retry: () => void;
}

export function sectionLoad(...queries: readonly Loadable[]): SectionLoad {
  const failed = () => queries.filter((query) => query.data() === undefined && query.error() !== null);
  return {
    error: computed(() => failed()[0]?.error() ?? null),
    retry: () => {
      for (const query of failed()) void query.refetch();
    },
  };
}
