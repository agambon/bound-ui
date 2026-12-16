import type { ContrastPairMeasurement, ThemeMode, TokenTier } from '@boundui/tokens';
import {
  CATEGORY_LABELS,
  TOKENS,
  categoryLabel,
  gradeFor,
  primaryPair,
  type ContrastGrade,
} from '../../lib/tokens';

export interface LedgerRow {
  readonly name: string;
  readonly tier: TokenTier;
  readonly category: string;
  readonly description: string;
  readonly value: string;
  readonly hex: string | undefined;
  readonly pair: ContrastPairMeasurement | undefined;
  readonly grade: ContrastGrade | undefined;
}

export type TierFilter = 'all' | TokenTier;
export type GradeFilter = 'all' | 'AAA' | 'AA' | 'UI 3:1';

export interface LedgerFilters {
  readonly query: string;
  readonly tier: TierFilter;
  readonly grade: GradeFilter;
  readonly category: string;
}

export const DEFAULT_FILTERS: LedgerFilters = {
  query: '',
  tier: 'all',
  grade: 'all',
  category: 'all',
};

const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS);

function categoryRank(category: string): number {
  const index = CATEGORY_ORDER.indexOf(category);
  return index === -1 ? CATEGORY_ORDER.length : index;
}

/** Rows in default order: by category rank, then manifest order within a category. */
export function buildRows(theme: ThemeMode): LedgerRow[] {
  const ordered = [...TOKENS].sort((a, b) => categoryRank(a.category) - categoryRank(b.category));
  return ordered.map((token) => {
    const pair = primaryPair(token.name, theme);
    return {
      name: token.name,
      tier: token.tier,
      category: token.category,
      description: token.description,
      value: token.values[theme],
      hex: token.hexPreview?.[theme],
      pair,
      grade: pair ? gradeFor(pair) : undefined,
    };
  });
}

export function filterRows(rows: readonly LedgerRow[], filters: LedgerFilters): LedgerRow[] {
  const needle = filters.query.trim().toLowerCase();
  return rows.filter((row) => {
    if (filters.tier !== 'all' && row.tier !== filters.tier) return false;
    if (filters.grade !== 'all' && row.grade !== filters.grade) return false;
    if (filters.category !== 'all' && row.category !== filters.category) return false;
    if (!needle) return true;
    const haystack = `${row.name} ${row.value} ${row.hex ?? ''} ${row.description} ${categoryLabel(row.category)}`;
    return haystack.toLowerCase().includes(needle);
  });
}

/** Facets other than the search box, counted for the compact layout's Filters button. */
export function activeFacetCount(filters: LedgerFilters): number {
  return [filters.tier !== 'all', filters.grade !== 'all', filters.category !== 'all'].filter(
    Boolean,
  ).length;
}
