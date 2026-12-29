/** The filled fields of a filter form, by name: `(submit)="section.setFilters(filterValues($event))"`. */
export function filterValues(event: SubmitEvent): Record<string, string | undefined> {
  event.preventDefault();
  const data = new FormData(event.target as HTMLFormElement);
  const names = [...(event.target as HTMLFormElement).elements].map((control) => control.getAttribute('name')).filter((name) => name !== null);
  // Several values of one filter travel separated by commas.
  return Object.fromEntries([...new Set(names)].map((name) => [name, data.getAll(name).join(',') || undefined]));
}
