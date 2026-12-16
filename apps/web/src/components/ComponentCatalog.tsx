import { useEffect, useMemo, useState } from 'react';
import type { ComponentGroupId, ComponentId } from '@boundui/contracts/literals';
import { Button, Collapsible, Input, Link, LinkButton, ToggleGroup } from '@boundui/ui';
import type { ExcludedPrimitive } from '../lib/contracts';
import { CatalogPreview } from './CatalogPreviews';
import { Icon } from './Icon';
import styles from './ComponentCatalog.module.css';

export interface CatalogEntry {
  readonly id: ComponentId;
  readonly name: string;
  readonly summary: string;
  readonly primitive: string;
  readonly backingKind: 'base-ui' | 'native';
}

export interface CatalogGroup {
  readonly id: ComponentGroupId;
  readonly name: string;
  readonly shortLabel: string;
  readonly entries: readonly CatalogEntry[];
}

const WIDE_CARD_IDS: ReadonlySet<ComponentId> = new Set(['table']);

function isWideCard(id: ComponentId): boolean {
  return WIDE_CARD_IDS.has(id);
}

export function ComponentCatalog({
  groups,
  excludedPrimitives,
}: {
  groups: readonly CatalogGroup[];
  excludedPrimitives: readonly ExcludedPrimitive[];
}) {
  const [query, setQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('all');

  // Preserve legacy /components/?view=workspace bookmarks by forwarding to /create/.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('view') === 'workspace') {
      window.location.replace('/create/');
    }
  }, []);

  const total = groups.reduce((sum, group) => sum + group.entries.length, 0);
  const baseUiCount = groups.reduce(
    (sum, group) => sum + group.entries.filter((entry) => entry.backingKind === 'base-ui').length,
    0,
  );
  const nativeCount = groups.reduce(
    (sum, group) => sum + group.entries.filter((entry) => entry.backingKind === 'native').length,
    0,
  );

  const groupOptions = useMemo(
    () => [
      { value: 'all', label: 'All' },
      ...groups.map((group) => ({
        value: group.id,
        label: group.shortLabel,
      })),
    ],
    [groups],
  );

  const selectedGroupName =
    selectedGroup === 'all'
      ? ''
      : (groups.find((group) => group.id === selectedGroup)?.name ?? selectedGroup);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const scopedGroups =
      selectedGroup === 'all' ? groups : groups.filter((group) => group.id === selectedGroup);

    if (!needle) return scopedGroups;
    return scopedGroups
      .map((group) => ({
        ...group,
        entries: group.entries.filter((entry) =>
          `${entry.name} ${entry.summary} ${entry.primitive} ${group.name}`
            .toLowerCase()
            .includes(needle),
        ),
      }))
      .filter((group) => group.entries.length > 0);
  }, [groups, query, selectedGroup]);

  const shown = visible.reduce((sum, group) => sum + group.entries.length, 0);
  const hasFilters = query.trim().length > 0 || selectedGroup !== 'all';

  const resetFilters = () => {
    setQuery('');
    setSelectedGroup('all');
  };

  const catalogTab = (
    <div className={styles.catalogStack}>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Input
            label="Filter components"
            labelHidden
            type="search"
            value={query}
            onValueChange={setQuery}
            placeholder="Filter components (dialog, input, tabs...)"
          />
        </div>
        <div className={styles.groupFilter}>
          <ToggleGroup
            label="Filter by category"
            size="sm"
            options={groupOptions}
            value={selectedGroup}
            onValueChange={setSelectedGroup}
          />
        </div>
        <p className={styles.count} role="status">
          {shown === total ? `${total} components` : `${shown} of ${total} components`}
        </p>
      </div>

      {visible.length === 0 ? (
        <div className={styles.empty}>
          <p>
            No component matches &ldquo;{query}&rdquo;
            {selectedGroupName ? ` in ${selectedGroupName}` : ''}.
          </p>
          {hasFilters ? (
            <Button variant="secondary" size="sm" onClick={resetFilters}>
              Reset filters
            </Button>
          ) : null}
        </div>
      ) : (
        visible.map((group) => {
          const headingId = `group-${group.id}`;
          // Render full-row wide cards after standard cards so visual and DOM tab order align.
          const orderedEntries = [
            ...group.entries.filter((entry) => !isWideCard(entry.id)),
            ...group.entries.filter((entry) => isWideCard(entry.id)),
          ];
          return (
            <section key={group.id} className={styles.group} aria-labelledby={headingId}>
              <div className={styles.groupHead}>
                <h2 id={headingId} className={styles.groupTitle}>
                  {group.name}
                </h2>
                <span className={styles.groupCount}>{group.entries.length}</span>
              </div>
              <ul className={styles.grid}>
                {orderedEntries.map((entry) => {
                  const wide = isWideCard(entry.id);
                  return (
                    <li
                      key={entry.id}
                      className={wide ? `${styles.card} ${styles.cardWide}` : styles.card}
                    >
                      <div
                        className={wide ? styles.stageWide : styles.stage}
                        data-density="compact"
                        inert
                        aria-hidden="true"
                      >
                        <CatalogPreview id={entry.id} />
                      </div>
                      <div className={styles.body}>
                        <div className={styles.cardHead}>
                          <h3 className={styles.name}>
                            <a className={styles.cardLink} href={`/components/${entry.id}/`}>
                              {entry.name}
                            </a>
                          </h3>
                          <span className={styles.arrow} aria-hidden="true">
                            <Icon name="arrow-right" />
                          </span>
                        </div>
                        <p className={styles.summary}>{entry.summary}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}

      <section className={styles.excluded} aria-label="Excluded Base UI primitives">
        <Collapsible
          keepMounted
          trigger={`Intentionally excluded Base UI primitives (${excludedPrimitives.length})`}
        >
          <p className={styles.excludedIntro}>
            These Base UI primitives are deliberately omitted from <code>@boundui/ui</code> to avoid
            duplicate APIs, hover-only interactions, or awkward touch and keyboard ergonomics.
          </p>
          <ul className={styles.excludedList}>
            {excludedPrimitives.map((item) => (
              <li key={item.entry} className={styles.excludedItem}>
                <code className={styles.excludedEntry}>@base-ui/react/{item.entry}</code>
                <div className={styles.excludedDetail}>
                  <p className={styles.excludedReason}>{item.reason}</p>
                  <p className={styles.excludedInstead}>
                    <span className={styles.excludedLabel}>Use instead:</span> {item.useInstead}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Collapsible>
      </section>
    </div>
  );

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headIntro}>
          <h1 className={styles.title}>Components</h1>
          <p className={styles.lead}>
            {total} accessible React components ({baseUiCount} on Base UI, {nativeCount} native
            HTML). None accept className or style props, so every screen stays on your tokens.
          </p>
          <p className={styles.summary}>
            Install via <code>npm install @boundui/ui @boundui/tokens</code> (
            <Link href="/docs/">docs</Link> or{' '}
            <Link href="https://www.npmjs.com/package/@boundui/ui" external>
              npm
            </Link>
            ).
          </p>
        </div>
        <div className={styles.headActions}>
          <LinkButton href="/docs/" variant="primary" size="sm">
            <Icon name="docs" />
            Get Started
          </LinkButton>
          <LinkButton href="/create/" variant="secondary" size="sm">
            <Icon name="wand" />
            Theme Workbench
          </LinkButton>
        </div>
      </header>

      {catalogTab}
    </div>
  );
}
