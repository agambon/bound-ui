import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import type { StatusTone } from '@boundui/contracts/literals';
import { useBoundDirection } from '../../theme/direction';
import { cx } from '../shared/cx';
import { CloseIcon } from '../shared/icons';
import a11y from '../../styles/a11y.module.css';
import control from '../../styles/control.module.css';
import tone from '../../styles/tone.module.css';
import styles from './TagGroup.module.css';

export interface TagItem {
  readonly value: string;
  readonly label: string;
  readonly tone?: StatusTone | undefined;
  readonly disabled?: boolean | undefined;
}

export interface TagGroupProps {
  label: string;
  labelHidden?: boolean | undefined;
  items: readonly TagItem[];
  onRemove: (value: string) => void;
  onClearAll?: (() => void) | undefined;
  clearAllLabel?: string | undefined;
  emptyText?: string | undefined;
  disabled?: boolean | undefined;
}

type FocusTarget =
  | { readonly kind: 'item'; readonly value: string }
  | { readonly kind: 'clear-all' }
  | { readonly kind: 'group' };

interface PendingAction {
  readonly kind: 'remove' | 'clear-all';
  readonly removedValues: readonly string[];
  readonly announcement: string;
  readonly hadFocusInside: boolean;
  readonly target: FocusTarget;
}

interface AnnouncementState {
  readonly text: string;
  readonly seq: number;
}

/**
 * Interactive removable tag and active-filter chip group. Requiring `onRemove` prevents overlap
 * with static `Badge` labels, while managing keyboard focus recovery, RTL arrow navigation,
 * committed screen-reader removal announcements, and 44px coarse touch targets inside the group.
 */
export function TagGroup({
  label,
  labelHidden = false,
  items,
  onRemove,
  onClearAll,
  clearAllLabel = 'Clear all',
  emptyText,
  disabled = false,
}: TagGroupProps) {
  const labelId = useId();
  const direction = useBoundDirection();
  const groupRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const clearAllRef = useRef<HTMLButtonElement>(null);
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const pendingActionRef = useRef<PendingAction | null>(null);
  const [announcement, setAnnouncement] = useState<AnnouncementState>({ text: '', seq: 0 });

  useEffect(() => {
    const pending = pendingActionRef.current;
    if (!pending) return;

    const currentValues = new Set(items.map((item) => item.value));
    const committed = pending.removedValues.every((val) => !currentValues.has(val));
    if (!committed) return;

    pendingActionRef.current = null;
    setAnnouncement((prev) => ({ text: pending.announcement, seq: prev.seq + 1 }));

    if (!pending.hadFocusInside) return;
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const focusStillEligible =
      active === null ||
      active === document.body ||
      (groupRef.current !== null && groupRef.current.contains(active));
    if (!focusStillEligible) return;

    if (pending.target.kind === 'item') {
      const nextBtn = buttonRefs.current.get(pending.target.value);
      if (nextBtn && !nextBtn.disabled) {
        nextBtn.focus();
        return;
      }
    }
    if (
      pending.target.kind === 'clear-all' &&
      clearAllRef.current &&
      !clearAllRef.current.disabled
    ) {
      clearAllRef.current.focus();
      return;
    }
    groupRef.current?.focus();
  }, [items]);

  const isItemDisabled = (item: TagItem) => Boolean(disabled || item.disabled);
  const hasRemovableItem = !disabled && items.some((item) => !item.disabled);

  const pickNextFocusTarget = (removedIndex: number): FocusTarget => {
    for (let i = removedIndex + 1; i < items.length; i += 1) {
      const candidate = items[i];
      if (candidate && !isItemDisabled(candidate)) {
        return { kind: 'item', value: candidate.value };
      }
    }
    for (let i = removedIndex - 1; i >= 0; i -= 1) {
      const candidate = items[i];
      if (candidate && !isItemDisabled(candidate)) {
        return { kind: 'item', value: candidate.value };
      }
    }
    if (onClearAll && items.length > 1 && !disabled) {
      return { kind: 'clear-all' };
    }
    return { kind: 'group' };
  };

  const handleGroupBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && groupRef.current?.contains(next)) return;
    // Focus moved to another control outside the group; never pull it back on a deferred commit.
    if (next !== null) {
      pendingActionRef.current = null;
    }
  };

  const handleRemove = (item: TagItem, index: number) => {
    if (isItemDisabled(item)) return;
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const hadFocusInside =
      active !== null && groupRef.current !== null && groupRef.current.contains(active);
    pendingActionRef.current = {
      kind: 'remove',
      removedValues: [item.value],
      announcement: `Removed ${item.label}`,
      hadFocusInside,
      target: pickNextFocusTarget(index),
    };
    onRemove(item.value);
  };

  const handleClearAll = () => {
    if (!hasRemovableItem || !onClearAll) return;
    const enabledValues = items.filter((item) => !item.disabled).map((item) => item.value);
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const hadFocusInside =
      active !== null && groupRef.current !== null && groupRef.current.contains(active);
    pendingActionRef.current = {
      kind: 'clear-all',
      removedValues: enabledValues,
      announcement: `Cleared ${label}`,
      hadFocusInside,
      target: { kind: 'group' },
    };
    onClearAll();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, item: TagItem, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      if (!event.repeat) handleRemove(item, index);
      return;
    }

    const enabledIndices: number[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const entry = items[i];
      if (entry && !isItemDisabled(entry)) enabledIndices.push(i);
    }
    const pos = enabledIndices.indexOf(index);
    if (pos === -1) return;

    const isRtl =
      direction === 'rtl' ||
      (typeof window !== 'undefined' &&
        listRef.current !== null &&
        window.getComputedStyle(listRef.current).direction === 'rtl');
    const nextKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const prevKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

    let targetIndex: number | undefined;
    if (event.key === nextKey) {
      targetIndex = enabledIndices[(pos + 1) % enabledIndices.length];
    } else if (event.key === prevKey) {
      targetIndex = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (event.key === 'Home') {
      targetIndex = enabledIndices[0];
    } else if (event.key === 'End') {
      targetIndex = enabledIndices[enabledIndices.length - 1];
    }

    if (targetIndex !== undefined) {
      event.preventDefault();
      const targetItem = items[targetIndex];
      if (targetItem) buttonRefs.current.get(targetItem.value)?.focus();
    }
  };

  return (
    <div
      ref={groupRef}
      role="group"
      tabIndex={-1}
      className={styles.group}
      aria-labelledby={labelId}
      onBlur={handleGroupBlur}
    >
      <span id={labelId} className={labelHidden ? a11y.srOnly : control.label}>
        {label}
      </span>
      <span role="status" aria-live="polite" aria-atomic="true" className={a11y.srOnly}>
        <span key={announcement.seq}>{announcement.text}</span>
      </span>
      {items.length === 0 ? (
        emptyText ? (
          <p className={styles.empty}>{emptyText}</p>
        ) : null
      ) : (
        <ul ref={listRef} className={styles.list}>
          {items.map((item, index) => {
            const itemDisabled = isItemDisabled(item);
            return (
              <li key={item.value} className={styles.item}>
                <span
                  className={cx(styles.tag, tone[item.tone ?? 'neutral'])}
                  data-disabled={itemDisabled || undefined}
                >
                  <span className={styles.text}>{item.label}</span>
                  <button
                    ref={(el) => {
                      if (el) buttonRefs.current.set(item.value, el);
                      else buttonRefs.current.delete(item.value);
                    }}
                    type="button"
                    className={styles.remove}
                    aria-label={`Remove ${item.label}`}
                    disabled={itemDisabled}
                    onClick={() => handleRemove(item, index)}
                    onKeyDown={(event) => handleKeyDown(event, item, index)}
                  >
                    <CloseIcon />
                  </button>
                </span>
              </li>
            );
          })}
          {onClearAll ? (
            <li className={styles.item}>
              <button
                ref={clearAllRef}
                type="button"
                className={styles.clearAll}
                disabled={!hasRemovableItem}
                onClick={handleClearAll}
              >
                {clearAllLabel}
              </button>
            </li>
          ) : null}
        </ul>
      )}
    </div>
  );
}
