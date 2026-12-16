import { useEffect, useRef, useState } from 'react';
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
  type SortingState,
} from '@tanstack/react-table';
import { Badge, Button, Table } from '@boundui/ui';
import { formatLc, formatRatio, type ContrastGrade } from '../../lib/tokens';
import { Icon } from '../Icon';
import type { LedgerRow } from './ledger-model';
import { Swatch } from './Swatch';
import styles from './TokenLedger.module.css';

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { text: sortFn_text, basic: sortFn_basic },
});

const helper = createColumnHelper<typeof features, LedgerRow>();

const columns = helper.columns([
  helper.accessor('name', { id: 'token', header: 'Token', sortFn: 'text' }),
  helper.accessor('tier', { id: 'tier', header: 'Edit rule', sortFn: 'text' }),
  helper.accessor('value', { id: 'value', header: 'Value', sortFn: 'text' }),
  helper.accessor((row) => row.pair?.wcagRatio, {
    id: 'contrast',
    header: 'Contrast',
    sortFn: 'basic',
    sortUndefined: 'last',
    sortDescFirst: true,
  }),
]);

const GRADE_TONES: Readonly<Record<ContrastGrade, 'success' | 'warning' | 'danger'>> = {
  AAA: 'success',
  AA: 'success',
  'UI 3:1': 'warning',
  'Below 3:1': 'danger',
};

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;

interface TokenLedgerProps {
  rows: readonly LedgerRow[];
  totalCount: number;
  selected: string;
  scrollRequest: number;
  onSelect: (name: string) => void;
  onClearFilters: () => void;
}

export function TokenLedger({
  rows,
  totalCount,
  selected,
  scrollRequest,
  onSelect,
  onClearFilters,
}: TokenLedgerProps) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const ledgerRef = useRef<HTMLDivElement>(null);

  // Center a jumped-to row inside the table scroll box without shifting the outer window scroll.
  useEffect(() => {
    if (scrollRequest === 0) return;
    const scroller = ledgerRef.current?.firstElementChild;
    const row = ledgerRef.current?.querySelector<HTMLTableRowElement>('tr[data-selected]');
    if (scroller instanceof HTMLElement && row) {
      const targetTop = row.offsetTop - scroller.clientHeight / 2 + row.offsetHeight / 2;
      scroller.scrollTop = Math.max(0, targetTop);
    }
  }, [rows, scrollRequest, selected]);

  const table = useTable({
    features,
    columns,
    data: rows as LedgerRow[],
    state: { sorting },
    onSortingChange: setSorting,
    enableMultiSort: false,
  });

  return (
    <div ref={ledgerRef} className={styles.ledger}>
      <Table caption={`All design tokens, showing ${rows.length} of ${totalCount}`} stickyHeader>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const direction = header.column.getIsSorted();
                const label = String(header.column.columnDef.header);
                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={direction ? ARIA_SORT[direction] : 'none'}
                    className={styles[`col_${header.column.id}`]}
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const next = header.column.getNextSortingOrder();
                        setSorting(next ? [{ id: header.column.id, desc: next === 'desc' }] : []);
                      }}
                    >
                      {label}
                      <Icon
                        name={
                          direction === 'asc'
                            ? 'arrow-up'
                            : direction === 'desc'
                              ? 'arrow-down'
                              : 'sort'
                        }
                      />
                    </Button>
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => {
            const token = row.original;
            const isSelected = token.name === selected;
            return (
              <tr key={token.name} data-selected={isSelected || undefined} className={styles.row}>
                <th scope="row" className={styles.col_token}>
                  <Button variant="ghost" size="sm" onClick={() => onSelect(token.name)}>
                    <Swatch color={token.hex ? `var(${token.name})` : undefined} />
                    <span className={styles.mono}>{token.name}</span>
                    {isSelected ? <span className="visually-hidden">, selected</span> : null}
                  </Button>
                </th>
                <td className={styles.col_tier}>
                  <Badge tone={token.tier === 'protected' ? 'neutral' : 'info'}>
                    {token.tier === 'protected' ? 'Locked' : 'Customizable'}
                  </Badge>
                </td>
                <td className={styles.col_value} data-theme-value="">
                  <span className={styles.valuePrimary}>{token.value}</span>
                  {token.hex ? <span className={styles.valueSecondary}>{token.hex}</span> : null}
                </td>
                <td className={styles.col_contrast} data-theme-value="">
                  {token.pair && token.grade ? (
                    <span className={styles.score}>
                      <span className={styles.scoreValues}>
                        <span className={styles.ratio}>{formatRatio(token.pair.wcagRatio)}</span>
                        <span className={styles.lc}>{formatLc(token.pair.apcaLc)}</span>
                      </span>
                      <Badge tone={GRADE_TONES[token.grade]}>{token.grade}</Badge>
                    </span>
                  ) : (
                    <span className={styles.muted}>{token.hex ? 'Not paired' : 'Not a color'}</span>
                  )}
                </td>
              </tr>
            );
          })}
          {rows.length === 0 ? (
            <tr>
              <td colSpan={4}>
                <div className={styles.empty}>
                  <p>No tokens match these filters.</p>
                  <Button size="sm" onClick={onClearFilters}>
                    Clear filters
                  </Button>
                </div>
              </td>
            </tr>
          ) : null}
        </tbody>
      </Table>
    </div>
  );
}
