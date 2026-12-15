import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { usePortalContainer } from '../../theme/portal-container';
import { CloseGlyph, closeButtonClass } from '../shared/close';
import { cx } from '../shared/cx';
import { SearchIcon } from '../shared/icons';
import overlay from '../../styles/overlay.module.css';
import popup from '../../styles/popup.module.css';
import styles from './CommandPalette.module.css';

export interface CommandItem {
  readonly id: string;
  readonly group: string;
  readonly label: string;
  readonly hint?: string | undefined;
  readonly onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: readonly CommandItem[];
  placeholder?: string | undefined;
  label?: string | undefined;
  emptyMessage?: string | undefined;
}

interface CommandGroup {
  readonly name: string;
  readonly items: readonly CommandItem[];
}

/** Filters by label and group, then groups in first-seen order so arrow keys follow visual order. */
function groupMatches(items: readonly CommandItem[], query: string): CommandGroup[] {
  const needle = query.trim().toLowerCase();
  const groups = new Map<string, CommandItem[]>();
  for (const item of items) {
    if (needle && !`${item.label} ${item.group}`.toLowerCase().includes(needle)) continue;
    const bucket = groups.get(item.group);
    if (bucket) bucket.push(item);
    else groups.set(item.group, [item]);
  }
  return [...groups].map(([name, grouped]) => ({ name, items: grouped }));
}

function PaletteBody({
  items,
  placeholder,
  label,
  emptyMessage,
  onRun,
}: {
  items: readonly CommandItem[];
  placeholder: string;
  label: string;
  emptyMessage: string;
  onRun: (item: CommandItem) => void;
}) {
  const baseId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const groups = useMemo(() => groupMatches(items, query), [items, query]);
  const ordered = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const indexById = useMemo(
    () => new Map(ordered.map((item, index) => [item.id, index])),
    [ordered],
  );
  const activeIndex = Math.min(active, ordered.length - 1);
  const activeItem = ordered[activeIndex];
  // Index-based ids stay valid IDREFs even when consumer ids or group names contain spaces.
  const optionId = (index: number) => `${baseId}-option-${index}`;

  useEffect(() => {
    // jsdom and some embedded webviews lack scrollIntoView.
    listRef.current?.querySelector('[data-highlighted]')?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const last = ordered.length - 1;
    switch (event.key) {
      case 'ArrowDown':
        setActive(activeIndex >= last ? 0 : activeIndex + 1);
        break;
      case 'ArrowUp':
        setActive(activeIndex <= 0 ? last : activeIndex - 1);
        break;
      case 'Home':
        setActive(0);
        break;
      case 'End':
        setActive(last);
        break;
      case 'Enter':
        // Enter that commits an IME composition belongs to the input method, not the palette.
        if (event.nativeEvent.isComposing) return;
        if (activeItem) onRun(activeItem);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <>
      <div className={styles.searchBar}>
        <span className={styles.searchIcon} aria-hidden="true">
          <SearchIcon />
        </span>
        <input
          ref={inputRef}
          className={styles.search}
          type="text"
          role="combobox"
          aria-label={placeholder}
          aria-expanded="true"
          aria-controls={`${baseId}-list`}
          aria-autocomplete="list"
          aria-activedescendant={activeItem ? optionId(activeIndex) : undefined}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        {query.length > 0 ? (
          <button
            type="button"
            className={styles.clearButton}
            onClick={() => {
              setQuery('');
              setActive(0);
              inputRef.current?.focus();
            }}
          >
            Clear
          </button>
        ) : null}
        <BaseDialog.Close className={closeButtonClass} aria-label="Close">
          <CloseGlyph />
        </BaseDialog.Close>
      </div>
      <div className={styles.results} ref={listRef}>
        <div role="listbox" id={`${baseId}-list`} aria-label={label}>
          {groups.map((group, groupIndex) => {
            const labelId = `${baseId}-group-${groupIndex}`;
            return (
              <div key={group.name} role="group" aria-labelledby={labelId} className={styles.group}>
                <div id={labelId} className={cx(popup.groupLabel, styles.groupLabel)}>
                  {group.name}
                </div>
                {group.items.map((item) => {
                  const index = indexById.get(item.id) ?? -1;
                  const isActive = index === activeIndex;
                  return (
                    // Keyboard selection lives on the search input via aria-activedescendant.
                    // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events
                    <div
                      key={item.id}
                      id={optionId(index)}
                      role="option"
                      tabIndex={-1}
                      aria-selected={isActive}
                      data-highlighted={isActive ? '' : undefined}
                      className={cx(popup.item, styles.item)}
                      onPointerMove={() => setActive(index)}
                      onClick={() => onRun(item)}
                    >
                      <span className={popup.itemText}>{item.label}</span>
                      {item.hint ? <span className={popup.hint}>{item.hint}</span> : null}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        {ordered.length === 0 ? (
          <p className={popup.empty} role="status">
            {emptyMessage}
          </p>
        ) : null}
      </div>
      <div className={styles.footer}>
        <div className={styles.hints} aria-hidden="true">
          <span className={styles.hintPair}>
            <kbd className={styles.keycap}>↑</kbd>
            <kbd className={styles.keycap}>↓</kbd>
            <span>Navigate</span>
          </span>
          <span className={styles.hintPair}>
            <kbd className={styles.keycap}>↵</kbd>
            <span>Select</span>
          </span>
          <span className={styles.hintPair}>
            <kbd className={styles.keycap}>Esc</kbd>
            <span>Close</span>
          </span>
        </div>
        <span className={styles.count}>
          {ordered.length === 1 ? '1 result' : `${ordered.length} results`}
        </span>
      </div>
    </>
  );
}

export function CommandPalette({
  open,
  onOpenChange,
  items,
  placeholder = 'Search commands',
  label = 'Command palette',
  emptyMessage = 'No commands match your search.',
}: CommandPaletteProps) {
  const container = usePortalContainer();

  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal container={container}>
        <BaseDialog.Backdrop className={overlay.backdrop} />
        <BaseDialog.Popup className={cx(overlay.dialog, styles.palette)} aria-label={label}>
          {/* Mounted only while open, so the query and highlight reset on every open. */}
          <PaletteBody
            items={items}
            placeholder={placeholder}
            label={label}
            emptyMessage={emptyMessage}
            onRun={(item) => {
              onOpenChange(false);
              item.onSelect();
            }}
          />
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
