import { useEffect, useRef } from 'react';
import { Avatar, Badge, Button, Card, ThemeProvider } from '@boundui/ui';
import type { ThemeMode } from '@boundui/tokens';
import type { ColorScheme, ContrastMode } from '@boundui/contracts/literals';
import type { IconName } from '../lib/icon-names';
import { Icon } from './Icon';
import {
  ALL_EXAMPLE_BRAND_VAR_NAMES,
  getInvertedThemeMode,
  resolveExampleBrandVars,
  type ExampleBrandSpec,
} from './workspace-brand-skins';
import styles from './WorkspacePreview.module.css';

export type WorkspaceSectionId = 'overview' | 'members' | 'approvals' | 'policy';

interface NavEntry {
  readonly id: WorkspaceSectionId;
  readonly label: string;
  readonly icon: IconName;
  readonly count?: string | undefined;
}

interface WorkspaceNavRailProps {
  readonly brand: ExampleBrandSpec;
  readonly siteTheme: ThemeMode;
  readonly activeSection: WorkspaceSectionId;
  readonly memberCount: number;
  readonly onSelectSection: (section: WorkspaceSectionId) => void;
}

export function WorkspaceNavRail({
  brand,
  siteTheme,
  activeSection,
  memberCount,
  onSelectSection,
}: WorkspaceNavRailProps) {
  const invertScopeRef = useRef<HTMLDivElement>(null);
  const isInverted = brand.railStyle === 'inverted';
  const isFloating = brand.railStyle === 'floating';
  const activeVariant =
    brand.id === 'clinical' || brand.id === 'default' || brand.id === 'editorial'
      ? 'secondary'
      : 'primary';
  const invertedTheme = getInvertedThemeMode(siteTheme);
  const invertedScheme: ColorScheme = siteTheme.startsWith('dark') ? 'light' : 'dark';
  const invertedContrast: ContrastMode = siteTheme.endsWith('-contrast') ? 'high' : 'standard';

  useEffect(() => {
    const node = invertScopeRef.current;
    if (!node) return;
    if (!isInverted) {
      for (const name of ALL_EXAMPLE_BRAND_VAR_NAMES) {
        node.style.removeProperty(name);
      }
      return;
    }
    const vars = resolveExampleBrandVars(brand.id, invertedTheme);
    for (const name of ALL_EXAMPLE_BRAND_VAR_NAMES) {
      const value = vars[name];
      if (value !== undefined) node.style.setProperty(name, value);
      else node.style.removeProperty(name);
    }
    return () => {
      for (const name of ALL_EXAMPLE_BRAND_VAR_NAMES) {
        node.style.removeProperty(name);
      }
    };
  }, [brand.id, invertedTheme, isInverted]);

  const items: readonly NavEntry[] = [
    { id: 'overview', label: 'Overview', icon: 'home' },
    { id: 'members', label: 'Members', icon: 'components', count: String(memberCount) },
    { id: 'approvals', label: 'Approvals', icon: 'motion' },
    { id: 'policy', label: 'Policy', icon: 'docs' },
  ];

  const railBody = (
    <div className={styles.railInner}>
      <div className={styles.railHeader}>
        <div className={styles.railBrandRow}>
          <span className={styles.railMark} aria-hidden="true">
            NC
          </span>
          <div className={styles.railBrandText}>
            <span className={styles.railAppName}>
              <bdi dir="ltr">Northstar Cloud</bdi>
            </span>
            <span className={styles.railSub}>Sample app</span>
          </div>
        </div>
        <Badge tone="neutral">{brand.id === 'default' ? 'Starter' : brand.label}</Badge>
      </div>

      <nav className={styles.railNav} aria-label="Sample workspace sections">
        {items.map((item) => {
          const isCurrent = activeSection === item.id;
          return (
            <div key={item.id} className={styles.railNavItem}>
              <Button
                variant={isCurrent ? activeVariant : 'ghost'}
                size="sm"
                fullWidth
                ariaPressed={isCurrent}
                onClick={() => onSelectSection(item.id)}
              >
                <span className={styles.railBtnContent}>
                  <span className={styles.railIcon} aria-hidden="true">
                    <Icon name={item.icon} />
                  </span>
                  <span className={styles.railItemLabel}>{item.label}</span>
                  {item.count ? <span className={styles.railCount}>{item.count}</span> : null}
                </span>
              </Button>
            </div>
          );
        })}
      </nav>

      <div className={styles.railFooter}>
        <div className={styles.railUser}>
          <Avatar name="Elena Park" size="sm" decorative />
          <div className={styles.railUserMeta}>
            <span className={styles.railUserName}>
              <bdi dir="ltr">Elena Park</bdi>
            </span>
            <span className={styles.railUserRole}>Owner · Local demo</span>
          </div>
        </div>
      </div>
    </div>
  );

  const railContent = isFloating ? (
    <div className={styles.railFloating}>{railBody}</div>
  ) : (
    <Card surface="elevated" padding="sm">
      {railBody}
    </Card>
  );

  return (
    <aside className={styles.railColumn} data-rail-style={brand.railStyle}>
      {isInverted ? (
        <ThemeProvider theme={invertedScheme} contrast={invertedContrast}>
          <div ref={invertScopeRef} className={styles.kpiInvertScope}>
            {railContent}
          </div>
        </ThemeProvider>
      ) : (
        <div ref={invertScopeRef} className={styles.railSlot}>
          {railContent}
        </div>
      )}
    </aside>
  );
}
