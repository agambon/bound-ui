import { useState } from 'react';
import { Button, Card, Field, TagGroup, ToggleGroup, useToast, type TagItem } from '@boundui/ui';
import {
  DatePicker,
  DateRangePicker,
  type DateRange,
  type DateRangePreset,
} from '@boundui/ui/date-picker';
import '@boundui/ui/date-picker/styles.css';
import type {
  ColorScheme,
  ContrastMode,
  DensityMode,
  Direction,
  MotionMode,
} from '@boundui/contracts/literals';
import styles from '../styles/app.module.css';

const AUDIT_PRESETS: readonly DateRangePreset[] = [
  { label: 'Q2 2026', value: { start: '2026-04-01', end: '2026-06-30' } },
  { label: 'June 2026', value: { start: '2026-06-01', end: '2026-06-30' } },
];

const INITIAL_ALERT_FILTERS: readonly TagItem[] = [
  { value: 'failed-payments', label: 'Failed payments', tone: 'danger' },
  { value: 'net-30', label: 'Net-30 reminders', tone: 'info' },
  { value: 'audit-exports', label: 'Audit exports', tone: 'neutral' },
];

export interface ScheduleSettingsViewProps {
  readonly scheme: ColorScheme;
  readonly contrast: ContrastMode;
  readonly density: DensityMode;
  readonly dir: Direction;
  readonly motion: MotionMode;
  readonly onSchemeChange: (next: ColorScheme) => void;
  readonly onContrastChange: (next: ContrastMode) => void;
  readonly onDensityChange: (next: DensityMode) => void;
  readonly onDirChange: (next: Direction) => void;
  readonly onMotionChange: (next: MotionMode) => void;
}

export function ScheduleSettingsView({
  scheme,
  contrast,
  density,
  dir,
  motion,
  onSchemeChange,
  onContrastChange,
  onDensityChange,
  onDirChange,
  onMotionChange,
}: ScheduleSettingsViewProps) {
  const { toast } = useToast();
  const [cutoffDate, setCutoffDate] = useState<string | null>('2026-06-30');
  const [auditWindow, setAuditWindow] = useState<DateRange | null>({
    start: '2026-06-01',
    end: '2026-06-30',
  });
  const [alertFilters, setAlertFilters] = useState<readonly TagItem[]>(INITIAL_ALERT_FILTERS);

  return (
    <div className={styles.stack}>
      <header className={styles.pageHeader}>
        <div className={styles.pageHeading}>
          <h1 className={styles.pageTitle}>Schedule &amp; settings</h1>
          <p className={styles.pageLead}>
            Set the monthly billing cutoff date, audit export window, and workspace display
            preferences.
          </p>
        </div>
      </header>

      <div className={styles.twoCol}>
        <Card surface="elevated" padding="lg">
          <div className={styles.stack}>
            <h2 className={styles.chartTitle}>Billing schedule</h2>
            <Field description="Invoice run closes at 23:59 UTC on this date.">
              <DatePicker
                label="Monthly cutoff date"
                value={cutoffDate}
                onValueChange={(next) => {
                  setCutoffDate(next);
                  toast({
                    title: next ? `Billing cutoff set to ${next}` : 'Billing cutoff cleared',
                    tone: 'info',
                  });
                }}
                min="2026-01-01"
                max="2027-12-31"
                name="cutoffDate"
              />
            </Field>
            <Field description="Exports ledger entries inside the selected ISO date span.">
              <DateRangePicker
                label="Audit export window"
                value={auditWindow}
                onValueChange={(next) => {
                  setAuditWindow(next);
                  toast({
                    title: next
                      ? `Audit window set to ${next.start} to ${next.end}`
                      : 'Audit window cleared',
                    tone: 'info',
                  });
                }}
                min="2026-01-01"
                max="2027-12-31"
                presets={AUDIT_PRESETS}
                startName="auditStart"
                endName="auditEnd"
              />
            </Field>
            <TagGroup
              label="Active alert filters"
              items={alertFilters}
              onRemove={(value) =>
                setAlertFilters((prev) => prev.filter((item) => item.value !== value))
              }
              onClearAll={() => setAlertFilters([])}
              emptyText="All billing alert filters cleared."
            />
            {alertFilters.length === 0 ? (
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setAlertFilters(INITIAL_ALERT_FILTERS)}
                >
                  Restore alert filters
                </Button>
              </div>
            ) : null}
          </div>
        </Card>

        <Card surface="elevated" padding="lg">
          <div className={styles.settingList}>
            <h2 className={styles.chartTitle}>Display &amp; accessibility</h2>
            <div className={styles.settingRow}>
              <p className={styles.settingLabel}>Theme</p>
              <ToggleGroup
                label="Theme"
                size="sm"
                options={[
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                ]}
                value={scheme}
                onValueChange={(v) => {
                  if (v === 'light' || v === 'dark') onSchemeChange(v);
                }}
              />
            </div>
            <div className={styles.settingRow}>
              <p className={styles.settingLabel}>Contrast</p>
              <ToggleGroup
                label="Contrast"
                size="sm"
                options={[
                  { value: 'standard', label: 'Standard' },
                  { value: 'high', label: 'High contrast' },
                ]}
                value={contrast}
                onValueChange={(v) => {
                  if (v === 'standard' || v === 'high') onContrastChange(v);
                }}
              />
            </div>
            <div className={styles.settingRow}>
              <p className={styles.settingLabel}>Density</p>
              <ToggleGroup
                label="Density"
                size="sm"
                options={[
                  { value: 'comfortable', label: 'Comfortable' },
                  { value: 'compact', label: 'Compact' },
                ]}
                value={density}
                onValueChange={(v) => {
                  if (v === 'comfortable' || v === 'compact') onDensityChange(v);
                }}
              />
            </div>
            <div className={styles.settingRow}>
              <p className={styles.settingLabel}>Reading direction</p>
              <ToggleGroup
                label="Reading direction"
                size="sm"
                options={[
                  { value: 'ltr', label: 'LTR' },
                  { value: 'rtl', label: 'RTL' },
                ]}
                value={dir}
                onValueChange={(v) => {
                  if (v === 'ltr' || v === 'rtl') onDirChange(v);
                }}
              />
            </div>
            <div className={styles.settingRow}>
              <p className={styles.settingLabel}>Motion</p>
              <ToggleGroup
                label="Motion"
                size="sm"
                options={[
                  { value: 'full', label: 'Full' },
                  { value: 'reduced', label: 'Reduced' },
                  { value: 'none', label: 'None' },
                ]}
                value={motion}
                onValueChange={(v) => {
                  if (v === 'full' || v === 'reduced' || v === 'none') onMotionChange(v);
                }}
              />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
