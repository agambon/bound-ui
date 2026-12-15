/** ToggleGroup options from a literal union, labeled in sentence case. */
export function options<T extends string>(values: readonly T[]) {
  return values.map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }));
}

/** Narrows a ToggleGroup string back to its literal union before calling the setter. */
export function pick<T extends string>(values: readonly T[], set: (value: T) => void) {
  return (value: string) => {
    const match = values.find((candidate) => candidate === value);
    if (match) set(match);
  };
}
