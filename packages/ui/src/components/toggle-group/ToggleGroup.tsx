import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup as BaseToggleGroup } from '@base-ui/react/toggle-group';
import type { ControlSize } from '@boundui/contracts/literals';
import { useBoundDirection } from '../../theme/direction';
import { cx } from '../shared/cx';
import styles from './ToggleGroup.module.css';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface ToggleGroupOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean | undefined;
}

export interface ToggleGroupProps {
  label: string;
  options: readonly ToggleGroupOption[];
  value: string | null;
  onValueChange: (value: string) => void;
  size?: ControlSize | undefined;
}

/**
 * Single-select segmented control. `value` is null when no option is active yet, such as before a
 * stored preference hydrates; every option then renders unpressed. Pressing the active option again
 * is ignored, so once something is selected the group never returns to empty.
 */
export function ToggleGroup({
  label,
  options,
  value,
  onValueChange,
  size = 'md',
}: ToggleGroupProps) {
  const direction = useBoundDirection();
  const groupRef = useRef<HTMLDivElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const hasMeasuredRef = useRef(false);
  const prevValueRef = useRef<string | null>(value);

  const syncIndicator = useCallback(
    (animate: boolean) => {
      const group = groupRef.current;
      const indicator = indicatorRef.current;
      if (!group || !indicator) return;

      const active = value === null ? null : group.querySelector<HTMLElement>('[data-pressed]');
      if (!active || active.offsetWidth === 0 || active.offsetHeight === 0) {
        delete group.dataset.indicatorReady;
        delete indicator.dataset.animated;
        hasMeasuredRef.current = false;
        return;
      }

      if (animate && hasMeasuredRef.current) {
        indicator.dataset.animated = 'true';
      } else {
        delete indicator.dataset.animated;
      }

      indicator.style.setProperty('--_tg-x', `${active.offsetLeft}px`);
      indicator.style.setProperty('--_tg-y', `${active.offsetTop}px`);
      indicator.style.setProperty('--_tg-w', `${active.offsetWidth}px`);
      indicator.style.setProperty('--_tg-h', `${active.offsetHeight}px`);
      group.dataset.indicatorReady = 'true';
      hasMeasuredRef.current = true;
    },
    [value],
  );

  useIsomorphicLayoutEffect(() => {
    const valueChanged = prevValueRef.current !== null && prevValueRef.current !== value;
    prevValueRef.current = value;
    syncIndicator(valueChanged);
  }, [syncIndicator, value, options, size, direction]);

  useEffect(() => {
    const group = groupRef.current;
    if (!group || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncIndicator(false);
    });
    observer.observe(group);
    return () => observer.disconnect();
  }, [syncIndicator]);

  return (
    <BaseToggleGroup
      ref={groupRef}
      className={styles.group}
      aria-label={label}
      value={value === null ? [] : [value]}
      onValueChange={(next) => {
        const [selected] = next;
        if (selected !== undefined) onValueChange(selected);
      }}
    >
      <span ref={indicatorRef} className={styles.indicator} aria-hidden="true" />
      {options.map((option) => (
        <Toggle
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className={cx(styles.item, styles[size])}
        >
          {option.label}
        </Toggle>
      ))}
    </BaseToggleGroup>
  );
}
