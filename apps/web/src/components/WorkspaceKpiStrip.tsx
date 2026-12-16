import { useEffect, useRef } from 'react';
import { Badge, Card, Progress, ThemeProvider } from '@boundui/ui';
import type { ThemeMode } from '@boundui/tokens';
import type { ColorScheme, ContrastMode } from '@boundui/contracts/literals';
import type { StatusTone } from '@boundui/contracts/literals';
import {
  ALL_EXAMPLE_BRAND_VAR_NAMES,
  getInvertedThemeMode,
  resolveExampleBrandVars,
  type ExampleBrandSpec,
} from './workspace-brand-skins';
import { SEAT_LIMIT, type WorkspaceMember } from './workspace-preview-data';
import { ApproverBars, SeatSparkline } from './WorkspaceMicroCharts';
import styles from './WorkspacePreview.module.css';

interface WorkspaceKpiStripProps {
  readonly brand: ExampleBrandSpec;
  readonly siteTheme: ThemeMode;
  readonly members: readonly WorkspaceMember[];
  readonly seatTone: StatusTone;
}

export function WorkspaceKpiStrip({ brand, siteTheme, members, seatTone }: WorkspaceKpiStripProps) {
  const contrastScopeRef = useRef<HTMLDivElement>(null);
  const activeCount = members.filter((member) => member.status === 'active').length;
  const invitedCount = members.filter((member) => member.status === 'invited').length;
  const approverCount = members.filter(
    (member) => member.role === 'admin' || member.role === 'editor',
  ).length;
  const adminCount = members.filter((member) => member.role === 'admin').length;

  const isHybrid = Boolean(brand.hybridAccentCard);
  const invertedTheme = getInvertedThemeMode(siteTheme);
  const invertedScheme: ColorScheme = siteTheme.startsWith('dark') ? 'light' : 'dark';
  const invertedContrast: ContrastMode = siteTheme.endsWith('-contrast') ? 'high' : 'standard';

  // Apply the brand's opposite-polarity tokens inside the nested ThemeProvider on hybrid skins.
  useEffect(() => {
    const node = contrastScopeRef.current;
    if (!node) return;
    if (!isHybrid) {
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
  }, [brand.id, invertedTheme, isHybrid]);

  const usageCard = (
    <Card surface="elevated" padding="md">
      <div className={styles.kpiCard}>
        <div className={styles.kpiHeader}>
          <span className={styles.kpiLabel}>Build quota</span>
          <Badge tone="neutral">{isHybrid ? 'Nested ThemeProvider' : '64% used'}</Badge>
        </div>
        <div className={styles.kpiValueRow}>
          <span className={styles.kpiValue}>
            <bdi dir="ltr">1,280</bdi>
          </span>
          <span className={styles.kpiUnit}>
            <bdi dir="ltr">/ 2,000 min</bdi>
          </span>
        </div>
        <div className={styles.usageBlock}>
          <Progress label="Monthly build minutes" value={64} />
          <p className={styles.usageNote}>
            <bdi dir="ltr">1,280 of 2,000 sample build minutes used in Northstar Cloud.</bdi>
          </p>
        </div>
      </div>
    </Card>
  );

  return (
    <div className={styles.kpiGrid} role="region" aria-label="Workspace summary metrics">
      <Card surface="elevated" padding="md">
        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Active seats</span>
            <Badge tone={seatTone}>
              <bdi dir="ltr">{`${members.length} of ${SEAT_LIMIT}`}</bdi>
            </Badge>
          </div>
          <div className={styles.kpiMetricRow}>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>
                <bdi dir="ltr">{activeCount}</bdi>
              </span>
              <span className={styles.kpiUnit}>
                <bdi dir="ltr">active</bdi>
              </span>
            </div>
            <SeatSparkline />
          </div>
          <p className={styles.kpiFoot}>
            <bdi dir="ltr">
              {invitedCount === 1 ? '1 pending invite' : `${invitedCount} pending invites`}
            </bdi>
          </p>
        </div>
      </Card>

      <Card surface="elevated" padding="md">
        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Release approvers</span>
            <Badge tone="neutral">
              <bdi dir="ltr">{`${adminCount} admin`}</bdi>
            </Badge>
          </div>
          <div className={styles.kpiMetricRow}>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>
                <bdi dir="ltr">{approverCount}</bdi>
              </span>
              <span className={styles.kpiUnit}>
                <bdi dir="ltr">reviewers</bdi>
              </span>
            </div>
            <ApproverBars barRadius={brand.chartBarRadius} />
          </div>
          <p className={styles.kpiFoot}>
            <bdi dir="ltr">Two approvals required before deploy</bdi>
          </p>
        </div>
      </Card>

      <div className={styles.kpiSlot}>
        {isHybrid ? (
          <ThemeProvider theme={invertedScheme} contrast={invertedContrast}>
            <div ref={contrastScopeRef} className={styles.kpiInvertScope}>
              {usageCard}
            </div>
          </ThemeProvider>
        ) : (
          <div ref={contrastScopeRef} className={styles.kpiInvertScope}>
            {usageCard}
          </div>
        )}
      </div>
    </div>
  );
}
