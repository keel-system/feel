/** The filled fields of a filter form, by name: `(submit)="section.setFilters(filterValues($event))"`. */
export function filterValues(event: SubmitEvent): Record<string, string | undefined> {
  event.preventDefault();
  const data = new FormData(event.target as HTMLFormElement);
  return Object.fromEntries([...data.entries()].map(([name, value]) => [name, typeof value === 'string' && value !== '' ? value : undefined]));
}
