import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Drawer,
  Input,
  LinkButton,
  Select,
  Tabs,
  ToggleGroup,
  useToast,
} from '@boundui/ui';
import { isDensityMode, setDensity, useDensity, useResolvedTheme } from '@boundui/ui/theme';
import dtcgJson from '@boundui/tokens/dtcg';
import { downloadTextFile } from '../lib/download';
import { COMPACT_LAYOUT_QUERY } from '../lib/shell';
import { DENSITY_OPTIONS } from '../lib/stage-controls';
import { trackEvent } from '../lib/track-event';
import {
  CATEGORY_LABELS,
  DEFAULT_TOKEN,
  MANIFEST,
  PASSING_PAIRS,
  PROTECTED_COUNT,
  SCOPED_COUNT,
  TOKENS,
  findToken,
} from '../lib/tokens';
import { Icon } from './Icon';
import { CalibrationStudio } from './workbench/CalibrationStudio';
import { ContrastStrip } from './workbench/ContrastStrip';
import { FoundationsBand } from './workbench/FoundationsBand';
import {
  DEFAULT_FILTERS,
  activeFacetCount,
  buildRows,
  filterRows,
  type GradeFilter,
  type LedgerFilters,
  type TierFilter,
} from './workbench/ledger-model';
import { TokenLedger } from './workbench/TokenLedger';
import styles from './workbench/TokenWorkbench.module.css';

export type TokensView = 'foundations' | 'tokens';

const TOKEN_PARAM = 'token';

const PAIR_TOTAL = MANIFEST.contrastPairs.length;
/** Only claim "All" when the build manifest really shows every contrast pair passing. */
const PAIR_SUMMARY =
  PASSING_PAIRS === PAIR_TOTAL
    ? `All ${PAIR_TOTAL} contrast pairs pass automatic checks`
    : `${PASSING_PAIRS} of ${PAIR_TOTAL} contrast pairs pass automatic checks`;

const TIER_OPTIONS = [
  { value: 'all', label: `All (${TOKENS.length})` },
  { value: 'protected', label: `Locked (${PROTECTED_COUNT})` },
  { value: 'scoped', label: `Customizable (${SCOPED_COUNT})` },
] as const;

const GRADE_OPTIONS = [
  { value: 'all', label: 'Any contrast' },
  { value: 'AAA', label: 'AAA' },
  { value: 'AA', label: 'AA' },
  { value: 'UI 3:1', label: 'UI 3:1+' },
] as const;

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All categories' },
  ...Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label })),
];

function isTokensView(value: string): value is TokensView {
  return value === 'foundations' || value === 'tokens';
}

function isTierFilter(value: string): value is TierFilter {
  return TIER_OPTIONS.some((option) => option.value === value);
}

function isGradeFilter(value: string): value is GradeFilter {
  return GRADE_OPTIONS.some((option) => option.value === value);
}

function writeTokenParam(name: string | null): void {
  const url = new URL(window.location.href);
  if (name) url.searchParams.set(TOKEN_PARAM, name);
  else url.searchParams.delete(TOKEN_PARAM);
  window.history.replaceState(window.history.state, '', url);
}

/**
 * Selection lives in `?token=` so any token is shareable. On desktop, inspecting a token from
 * Foundations, Ctrl+K, or a `?token=` deep link opens the All tokens split pane and scrolls the
 * row into view; on narrow viewports (< 75rem), inspection opens the slide-over Drawer.
 */
export function useTokenSelection() {
  const [view, setView] = useState<TokensView>('foundations');
  const [selected, setSelected] = useState(DEFAULT_TOKEN);
  const [scrollRequest, setScrollRequest] = useState(0);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get(TOKEN_PARAM);
    if (!findToken(requested) || !requested) return;
    setSelected(requested);
    setView('tokens');
    setScrollRequest((n) => n + 1);
    if (matchMedia(COMPACT_LAYOUT_QUERY).matches) setInspectorOpen(true);
  }, []);

  const selectFromFoundations = useCallback((name: string) => {
    if (!findToken(name)) return;
    setSelected(name);
    writeTokenParam(name);
    if (matchMedia(COMPACT_LAYOUT_QUERY).matches) {
      setInspectorOpen(true);
    } else {
      setView('tokens');
      setScrollRequest((n) => n + 1);
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, []);

  const selectFromLedger = useCallback((name: string) => {
    if (!findToken(name)) return;
    setSelected(name);
    writeTokenParam(name);
    if (matchMedia(COMPACT_LAYOUT_QUERY).matches) setInspectorOpen(true);
  }, []);

  const selectFromCommand = useCallback((name: string) => {
    if (!findToken(name)) return;
    setSelected(name);
    writeTokenParam(name);
    setView('tokens');
    setScrollRequest((n) => n + 1);
    if (matchMedia(COMPACT_LAYOUT_QUERY).matches) setInspectorOpen(true);
  }, []);

  const onInspectorOpenChange = useCallback((open: boolean) => {
    setInspectorOpen(open);
    if (!open) writeTokenParam(null);
  }, []);

  return {
    view,
    setView,
    selected,
    scrollRequest,
    selectFromFoundations,
    selectFromLedger,
    selectFromCommand,
    inspectorOpen,
    onInspectorOpenChange,
  };
}

interface TokenWorkbenchProps {
  view: TokensView;
  onViewChange: (view: TokensView) => void;
  selected: string;
  scrollRequest: number;
  onSelectFromFoundations: (name: string) => void;
  onSelectFromLedger: (name: string) => void;
  inspectorOpen: boolean;
  onInspectorOpenChange: (open: boolean) => void;
}

export function TokenWorkbench({
  view,
  onViewChange,
  selected,
  scrollRequest,
  onSelectFromFoundations,
  onSelectFromLedger,
  inspectorOpen,
  onInspectorOpenChange,
}: TokenWorkbenchProps) {
  const theme = useResolvedTheme();
  const density = useDensity();
  const { toast } = useToast();
  const [filters, setFilters] = useState<LedgerFilters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const onDensityChange = (value: string) => {
    if (isDensityMode(value)) setDensity(value);
  };

  const allRows = useMemo(() => buildRows(theme), [theme]);
  const rows = useMemo(() => filterRows(allRows, filters), [allRows, filters]);
  const facetCount = activeFacetCount(filters);

  // If a token was jumped to from Foundations, Ctrl+K, or a deep link while filters hid it, reset
  // filters so the jumped-to row is guaranteed to be present in the ledger.
  useEffect(() => {
    if (scrollRequest === 0) return;
    setFilters((current) =>
      filterRows(allRows, current).some((row) => row.name === selected) ? current : DEFAULT_FILTERS,
    );
  }, [allRows, scrollRequest, selected]);

  const update = (patch: Partial<LedgerFilters>) =>
    setFilters((current) => ({ ...current, ...patch }));

  const exportDtcg = () => {
    trackEvent('token_export', { format: 'dtcg' });
    downloadTextFile('tokens.dtcg.json', `${JSON.stringify(dtcgJson, null, 2)}\n`);
    toast({
      title: 'Downloaded tokens.dtcg.json',
      description: `All ${TOKENS.length} tokens in standard W3C DTCG JSON format.`,
      tone: 'success',
    });
  };

  const foundationsSelected = inspectorOpen ? selected : undefined;

  const foundationsTab = (
    <div className={styles.foundationsStack}>
      <ContrastStrip
        theme={theme}
        selected={foundationsSelected}
        onSelect={onSelectFromFoundations}
      />
      <FoundationsBand selected={foundationsSelected} onSelect={onSelectFromFoundations} />
    </div>
  );

  const explorerTab = (
    <section className={styles.explorerSection} aria-labelledby="ledger-heading">
      <h2 id="ledger-heading" className="visually-hidden">
        All design tokens
      </h2>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Input
            label="Search tokens"
            labelHidden
            type="search"
            value={filters.query}
            onValueChange={(query) => update({ query })}
            placeholder="Search tokens"
          />
        </div>
        <div className={styles.desktopFilters}>
          <ToggleGroup
            label="Edit rule"
            size="sm"
            options={TIER_OPTIONS}
            value={filters.tier}
            onValueChange={(value) => isTierFilter(value) && update({ tier: value })}
          />
          <div className={styles.filterSelect}>
            <Select
              label="Category"
              labelHidden
              options={CATEGORY_OPTIONS}
              value={filters.category}
              onValueChange={(value) => update({ category: value })}
            />
          </div>
          <div className={styles.gradeSelect}>
            <Select
              label="Contrast"
              labelHidden
              options={GRADE_OPTIONS}
              value={filters.grade}
              onValueChange={(value) => isGradeFilter(value) && update({ grade: value })}
            />
          </div>
          <div className={styles.densityToggle}>
            <ToggleGroup
              label="Row density"
              size="sm"
              options={DENSITY_OPTIONS}
              value={density}
              onValueChange={onDensityChange}
            />
          </div>
        </div>
        <div className={styles.filtersToggle}>
          <Button size="lg" onClick={() => setFiltersOpen(true)}>
            <Icon name="filters" />
            {facetCount > 0 ? `Filters (${facetCount})` : 'Filters'}
          </Button>
        </div>
      </div>

      <div className={styles.explorerSplit}>
        <div className={styles.ledgerColumn}>
          <TokenLedger
            rows={rows}
            totalCount={allRows.length}
            selected={selected}
            scrollRequest={scrollRequest}
            onSelect={onSelectFromLedger}
            onClearFilters={() => setFilters(DEFAULT_FILTERS)}
          />
          <p className={styles.ledgerFoot} role="status">
            Showing {rows.length} of {allRows.length} tokens. Every color displays accurately on
            standard screens (sRGB) in all four themes.
          </p>
        </div>
        <aside className={styles.inspector} aria-label="Token inspector">
          <CalibrationStudio name={selected} theme={theme} />
        </aside>
      </div>
    </section>
  );

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.pageIntro}>
          <h1 className={styles.pageTitle}>Design Tokens and Contrast</h1>
          <p className={styles.pageLead}>
            Default system palette: {TOKENS.length} tokens for color, typography, spacing, motion,
            and density. {PAIR_SUMMARY} across Light, Dark, Light High Contrast, and Dark High
            Contrast themes.
          </p>
        </div>
        <div className={styles.pageActions}>
          <LinkButton href="/create/" variant="secondary">
            <Icon name="wand" />
            Customize for your brand
          </LinkButton>
          <Button variant="primary" onClick={exportDtcg}>
            <Icon name="download" />
            Download tokens (JSON)
          </Button>
        </div>
      </header>

      <Tabs
        keepMounted
        value={view}
        onValueChange={(next) => isTokensView(next) && onViewChange(next)}
        items={[
          { value: 'foundations', label: 'Foundations', content: foundationsTab },
          { value: 'tokens', label: `All tokens (${TOKENS.length})`, content: explorerTab },
        ]}
      />

      <Drawer
        open={inspectorOpen}
        onOpenChange={onInspectorOpenChange}
        title="Token inspector"
        description="Readability checks, color values, override rules, and copy-paste snippets for the selected token."
      >
        <CalibrationStudio name={selected} theme={theme} />
      </Drawer>

      <Drawer open={filtersOpen} onOpenChange={setFiltersOpen} title="Filter tokens">
        <div className={styles.drawerFacets}>
          <div className={styles.drawerFacet}>
            <p className={styles.facetLabel}>Edit rule</p>
            <ToggleGroup
              label="Edit rule"
              options={TIER_OPTIONS}
              value={filters.tier}
              onValueChange={(value) => isTierFilter(value) && update({ tier: value })}
            />
          </div>
          <div className={styles.drawerFacet}>
            <p className={styles.facetLabel}>Contrast</p>
            <ToggleGroup
              label="Contrast"
              options={GRADE_OPTIONS}
              value={filters.grade}
              onValueChange={(value) => isGradeFilter(value) && update({ grade: value })}
            />
          </div>
          <Select
            label="Category"
            options={CATEGORY_OPTIONS}
            value={filters.category}
            onValueChange={(value) => update({ category: value })}
          />
          <div className={styles.drawerFacet}>
            <p className={styles.facetLabel}>Row density</p>
            <ToggleGroup
              label="Row density"
              options={DENSITY_OPTIONS}
              value={density}
              onValueChange={onDensityChange}
            />
          </div>
          <div className={styles.drawerActions}>
            <Button
              onClick={() =>
                setFilters((current) => ({ ...DEFAULT_FILTERS, query: current.query }))
              }
            >
              Reset filters
            </Button>
            <Button variant="primary" onClick={() => setFiltersOpen(false)}>
              {`Show ${rows.length} tokens`}
            </Button>
          </div>
        </div>
      </Drawer>
    </div>
  );
}
