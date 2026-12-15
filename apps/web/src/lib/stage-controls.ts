import { useCallback, useState } from 'react';

export const DENSITY_OPTIONS = [
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' },
] as const;

export const DIRECTION_OPTIONS = [
  { value: 'ltr', label: 'LTR' },
  { value: 'rtl', label: 'RTL' },
] as const;

export const MOTION_OPTIONS = [
  { value: 'full', label: 'Full' },
  { value: 'reduced', label: 'Reduced' },
  { value: 'none', label: 'None' },
] as const;

/**
 * Holds a local preview-stage override that tracks `siteValue` automatically whenever the user
 * changes the global site control, clearing stale overrides cleanly without an effect pass.
 */
export function useSiteSyncedState<T>(siteValue: T): readonly [T, (next: T) => void] {
  const [override, setOverride] = useState<{ readonly base: T; readonly value: T } | null>(null);
  const current = override !== null && override.base === siteValue ? override.value : siteValue;
  const setValue = useCallback(
    (next: T) => setOverride({ base: siteValue, value: next }),
    [siteValue],
  );
  return [current, setValue] as const;
}
