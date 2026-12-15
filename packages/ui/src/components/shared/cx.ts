/** Joins truthy class names; CSS Module lookups may be undefined when a class is absent. */
export function cx(...names: ReadonlyArray<string | false | null | undefined>): string {
  return names.filter(Boolean).join(' ');
}
