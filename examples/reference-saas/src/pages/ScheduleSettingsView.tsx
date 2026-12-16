import { useState } from 'react';
import { Card, Field, ToggleGroup, useToast } from '@boundui/ui';
import { DatePicker } from '@boundui/ui/date-picker';
import '@boundui/ui/date-picker/styles.css';
import type {
  ColorScheme,
  ContrastMode,
  DensityMode,
  Direction,
  MotionMode,
} from '@boundui/contracts/literals';
import styles from '../styles/app.module.css';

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

  return (
    <div className={styles.stack}>
      <header className={styles.pageHeader}>
        <div className={styles.pageHeading}>
          <h1 className={styles.pageTitle}>Schedule &amp; preferences</h1>
          <p className={styles.pageLead}>
            Optional @boundui/ui/date-picker subpath plus live Dark, High Contrast, Compact, RTL,
            and Motion mode verification.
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
          </div>
        </Card>

        <Card surface="elevated" padding="lg">
          <div className={styles.stack}>
            <h2 className={styles.chartTitle}>Display &amp; accessibility axes</h2>
            <ToggleGroup
              label="Color scheme"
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
            <ToggleGroup
              label="Direction"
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
        </Card>
      </div>
    </div>
  );
}
