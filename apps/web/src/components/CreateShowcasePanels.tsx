import { useState, type CSSProperties } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  CheckboxGroup,
  EmptyState,
  Field,
  Fieldset,
  IconButton,
  Input,
  MultiSelect,
  NumberField,
  Progress,
  RadioGroup,
  Select,
  Separator,
  Skeleton,
  Slider,
  Spinner,
  Switch,
  Tabs,
  Textarea,
  useToast,
} from '@boundui/ui';
import { Icon } from './Icon';
import styles from './WorkspacePreview.module.css';

const ENVIRONMENT_OPTIONS = [
  { value: 'production', label: 'Production', description: 'Customer-facing edge cluster' },
  { value: 'staging', label: 'Staging', description: 'Pre-release verification' },
  { value: 'preview', label: 'Preview', description: 'Per-pull-request builds' },
] as const;

const REGION_OPTIONS = [
  { value: 'us-east', label: 'US East' },
  { value: 'eu-central', label: 'EU Central' },
  { value: 'ap-tokyo', label: 'AP Tokyo' },
  { value: 'sa-east', label: 'SA East' },
] as const;

const CHECK_OPTIONS = [
  { value: 'contrast', label: 'WCAG contrast gate' },
  { value: 'motion', label: 'Motion proofs' },
  { value: 'a11y', label: 'Axe accessibility check' },
] as const;

const ROLLOUT_OPTIONS = [
  { value: 'canary', label: 'Canary (10% traffic)' },
  { value: 'gradual', label: 'Gradual (25% per hour)' },
  { value: 'immediate', label: 'Immediate cutover' },
] as const;

const CHART_SERIES = [
  {
    label: 'Core web',
    value: 84,
    formatted: '84k',
    barClass: 'chartBar1',
    token: '--bound-chart-1',
  },
  {
    label: 'CLI builds',
    value: 68,
    formatted: '68k',
    barClass: 'chartBar2',
    token: '--bound-chart-2',
  },
  {
    label: 'MCP checks',
    value: 57,
    formatted: '57k',
    barClass: 'chartBar3',
    token: '--bound-chart-3',
  },
  {
    label: 'ESLint runs',
    value: 49,
    formatted: '49k',
    barClass: 'chartBar4',
    token: '--bound-chart-4',
  },
  {
    label: 'Stylelint',
    value: 38,
    formatted: '38k',
    barClass: 'chartBar5',
    token: '--bound-chart-5',
  },
  {
    label: 'DTCG exports',
    value: 26,
    formatted: '26k',
    barClass: 'chartBar6',
    token: '--bound-chart-6',
  },
] as const;

/** Interactive controls, forms, validation states, and button hierarchy rendered inside the live theme. */
export function FormsShowcasePanel() {
  const { toast } = useToast();
  const [projectName, setProjectName] = useState('northstar-web');
  const [slug, setSlug] = useState('Northstar Main');
  const [environment, setEnvironment] = useState('production');
  const [regions, setRegions] = useState<readonly string[]>(['us-east', 'eu-central']);
  const [gates, setGates] = useState<readonly string[]>(['contrast', 'motion']);
  const [rollout, setRollout] = useState('canary');
  const [concurrency, setConcurrency] = useState<number | null>(4);
  const [ratePercent, setRatePercent] = useState(25);
  const [notes, setNotes] = useState('Deploy verified tokens before switching traffic.');
  const [autoRollback, setAutoRollback] = useState(true);
  const [requireAudit, setRequireAudit] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const slugError = /^[a-z0-9-]+$/.test(slug)
    ? undefined
    : 'Use lowercase letters, numbers, and hyphens only.';

  const handleSave = () => {
    setSubmitting(true);
    window.setTimeout(() => {
      setSubmitting(false);
      toast({
        title: 'Saved sample settings',
        description: `${projectName} (${regions.length} regions) updated in local preview.`,
        tone: 'success',
      });
    }, 350);
  };

  return (
    <div className={styles.showcaseGrid}>
      <Card surface="elevated" padding="lg">
        <div className={styles.showcaseStack}>
          <div className={styles.showcaseHeader}>
            <h2 className={styles.appTitle}>Release configuration</h2>
            <p className={styles.appSubtitle}>
              Inspect inputs, validation errors, multi-select tags, sliders, and form actions under
              your theme tokens.
            </p>
          </div>

          <Fieldset legend="Deployment target">
            <div className={styles.formColumns}>
              <Field description="Displayed in audit logs and deploy notices." required>
                <Input
                  label="Project name"
                  value={projectName}
                  onValueChange={setProjectName}
                  placeholder="northstar-web"
                />
              </Field>
              <Field
                description="Live inline validation state shown on error."
                error={slugError}
                required
              >
                <Input
                  label="Release slug"
                  value={slug}
                  onValueChange={setSlug}
                  placeholder="northstar-main"
                />
              </Field>
            </div>

            <div className={styles.formColumns}>
              <Select
                label="Target environment"
                options={ENVIRONMENT_OPTIONS}
                value={environment}
                onValueChange={setEnvironment}
              />
              <MultiSelect
                label="Edge regions"
                options={REGION_OPTIONS}
                value={regions}
                onValueChange={setRegions}
                placeholder="Choose regions"
              />
            </div>

            <div className={styles.formColumns}>
              <NumberField
                label="Parallel workers"
                value={concurrency}
                onValueChange={setConcurrency}
                min={1}
                max={16}
              />
              <Slider
                label="Canary traffic split"
                min={5}
                max={100}
                step={5}
                value={ratePercent}
                formatValue={(value) => `${value}%`}
                onValueChange={setRatePercent}
              />
            </div>

            <Textarea
              label="Release checklist note"
              value={notes}
              onValueChange={setNotes}
              rows={2}
            />
          </Fieldset>

          <div className={styles.showcaseActions}>
            <Button variant="primary" loading={submitting} onClick={handleSave}>
              Save configuration
            </Button>
            <Button variant="secondary" onClick={() => setSlug('northstar-main')}>
              Fix slug error
            </Button>
            <Button variant="ghost" onClick={() => setRegions(['us-east'])}>
              Reset regions
            </Button>
            <Button variant="destructive">Pause deploys</Button>
            <IconButton label="Copy release link" variant="secondary" icon={<Icon name="link" />} />
          </div>
        </div>
      </Card>

      <div className={styles.showcaseAside}>
        <Card surface="elevated" padding="md">
          <div className={styles.showcaseStack}>
            <h3 className={styles.showcaseSubheading}>Selection controls</h3>
            <CheckboxGroup
              label="Required build gates"
              options={CHECK_OPTIONS}
              value={gates}
              onValueChange={setGates}
            />
            <Separator decorative />
            <RadioGroup
              label="Rollout cadence"
              options={ROLLOUT_OPTIONS}
              value={rollout}
              onValueChange={setRollout}
            />
            <Separator decorative />
            <Checkbox
              label="Require two release sign-offs"
              checked={requireAudit}
              onCheckedChange={setRequireAudit}
            />
            <Switch
              label="Automatic rollback on 5xx spike"
              checked={autoRollback}
              onCheckedChange={setAutoRollback}
            />
          </div>
        </Card>

        <Card surface="elevated" padding="md">
          <div className={styles.showcaseStack}>
            <h3 className={styles.showcaseSubheading}>Tabs and surface contrast</h3>
            <Tabs
              defaultValue="tokens"
              items={[
                {
                  value: 'tokens',
                  label: 'Tokens',
                  content: (
                    <p className={styles.showcaseBody}>
                      Active tab indicator uses critically damped motion so wide labels never
                      overshoot their track.
                    </p>
                  ),
                },
                {
                  value: 'states',
                  label: 'States',
                  content: (
                    <p className={styles.showcaseBody}>
                      Focus rings, borders, and disabled controls inherit solved OKLCH values across
                      all four themes.
                    </p>
                  ),
                },
              ]}
            />
          </div>
        </Card>
      </div>
    </div>
  );
}

/** Multi-series governed chart tokens, semantic alerts, badges, loading, and empty states. */
export function ChartsAlertsShowcasePanel() {
  const [restored, setRestored] = useState(false);

  return (
    <div className={styles.showcaseGrid}>
      <Card surface="elevated" padding="lg">
        <div className={styles.showcaseStack}>
          <div className={styles.showcaseHeader}>
            <h2 className={styles.appTitle}>Governed chart palette</h2>
            <p className={styles.appSubtitle}>
              Six categorical series tokens (
              <code className={styles.nowrapCode}>--bound-chart-1</code> to{' '}
              <code className={styles.nowrapCode}>--bound-chart-6</code>), verified at 3:1 in
              standard themes and 4.5:1 in high contrast.
            </p>
          </div>

          <figure className={styles.chartFigure} aria-label="Weekly tool invocations by channel">
            <figcaption className={styles.chartCaption}>
              Sample 30-day workspace invocations (thousands, zero-baseline scale)
            </figcaption>
            <div className={styles.chartRows}>
              {CHART_SERIES.map((series) => (
                <div key={series.label} className={styles.chartRow}>
                  <span className={styles.chartLabel}>{series.label}</span>
                  <div className={styles.chartTrack} aria-hidden="true">
                    <div
                      className={`${styles.chartBar} ${styles[series.barClass]}`}
                      style={{ '--bar-pct': `${series.value}%` } as CSSProperties}
                    />
                  </div>
                  <span className={styles.chartValue}>{series.formatted}</span>
                </div>
              ))}
            </div>
          </figure>

          <Separator decorative />

          <div className={styles.showcaseStack}>
            <h3 className={styles.showcaseSubheading}>Semantic status badges</h3>
            <div className={styles.badgeStrip}>
              <Badge tone="neutral">Neutral</Badge>
              <Badge tone="info">Scheduled</Badge>
              <Badge tone="success">Verified</Badge>
              <Badge tone="warning">Pending review</Badge>
              <Badge tone="danger">Blocked</Badge>
            </div>
          </div>

          <div className={styles.showcaseStack}>
            <h3 className={styles.showcaseSubheading}>Loading indicators</h3>
            <Progress label="Token build pipeline" value={78} />
            <div className={styles.loadingRow}>
              <Spinner label="Checking contrast pairs" />
              <div className={styles.skeletonCol}>
                <Skeleton shape="text" lines={2} />
              </div>
            </div>
          </div>
        </div>
      </Card>

      <div className={styles.showcaseAside}>
        <Card surface="elevated" padding="md">
          <div className={styles.showcaseStack}>
            <h3 className={styles.showcaseSubheading}>Semantic alerts</h3>
            <Alert tone="info" title="Scoped theme active">
              Status hues stay independent from your brand accent so warnings and errors never blend
              into primary buttons.
            </Alert>
            <Alert tone="success" title="All contrast pairs passed">
              Every foreground and surface pair meets WCAG AA in standard themes and AAA in high
              contrast.
            </Alert>
            <Alert tone="warning" title="Protected token change">
              Modifying core token sources requires explicit approval in CI.
            </Alert>
            <Alert tone="danger" title="Deploy blocked by lint drift">
              Fix hardcoded color literals before merging to main.
            </Alert>
          </div>
        </Card>

        <Card surface="subtle" padding="md">
          <EmptyState
            icon={<Icon name="docs" />}
            title={restored ? 'Sample webhook restored' : 'No custom webhooks yet'}
            description={
              restored
                ? 'Incoming release notifications are ready to test in your local preview.'
                : 'Connect a webhook endpoint to stream build verification summaries into Slack or PagerDuty.'
            }
            action={
              <Button variant="primary" size="sm" onClick={() => setRestored((v) => !v)}>
                {restored ? 'Reset empty state' : 'Add sample webhook'}
              </Button>
            }
          />
        </Card>
      </div>
    </div>
  );
}
