import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  IconButton,
  Switch,
  Table,
  ToggleGroup,
  useToast,
} from '@boundui/ui';
import {
  BUTTON_VARIANTS,
  ICON_BUTTON_VARIANTS,
  SIZES,
  TONES,
  type ButtonVariant,
  type ControlSize,
  type IconButtonVariant,
  type StatusTone,
} from '@boundui/contracts/literals';
import { Icon } from '../Icon';
import { options, pick } from './options';
import { Controls, Stage } from './Stage';
import styles from './Specimens.module.css';

export function ButtonSpecimen() {
  const { toast } = useToast();
  const [variant, setVariant] = useState<ButtonVariant>('primary');
  const [size, setSize] = useState<ControlSize>('md');
  const [loading, setLoading] = useState(false);
  const [disabled, setDisabled] = useState(false);
  return (
    <>
      <Controls>
        <ToggleGroup
          label="Variant"
          size="sm"
          options={options(BUTTON_VARIANTS)}
          value={variant}
          onValueChange={pick(BUTTON_VARIANTS, setVariant)}
        />
        <ToggleGroup
          label="Size"
          size="sm"
          options={options(SIZES)}
          value={size}
          onValueChange={pick(SIZES, setSize)}
        />
        <Switch label="Loading" checked={loading} onCheckedChange={setLoading} />
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="Button specimen">
        <Button
          variant={variant}
          size={size}
          loading={loading}
          disabled={disabled}
          onClick={() => toast({ title: 'Changes saved', tone: 'success' })}
        >
          Save changes
        </Button>
      </Stage>
    </>
  );
}

export function IconButtonSpecimen() {
  const { toast } = useToast();
  const [variant, setVariant] = useState<IconButtonVariant>('secondary');
  const [size, setSize] = useState<ControlSize>('md');
  const [loading, setLoading] = useState(false);
  const [pinned, setPinned] = useState(false);
  return (
    <>
      <Controls>
        <ToggleGroup
          label="Variant"
          size="sm"
          options={options(ICON_BUTTON_VARIANTS)}
          value={variant}
          onValueChange={pick(ICON_BUTTON_VARIANTS, setVariant)}
        />
        <ToggleGroup
          label="Size"
          size="sm"
          options={options(SIZES)}
          value={size}
          onValueChange={pick(SIZES, setSize)}
        />
        <Switch label="Loading" checked={loading} onCheckedChange={setLoading} />
      </Controls>
      <Stage label="IconButton specimen">
        <IconButton
          label="Copy token name"
          variant={variant}
          size={size}
          loading={loading}
          icon={<Icon name="copy" />}
          onClick={() => toast({ title: 'Copied --bound-action-primary-bg', tone: 'success' })}
        />
        <IconButton
          label={pinned ? 'Unpin token' : 'Pin token'}
          variant={variant}
          size={size}
          ariaPressed={pinned}
          icon={<Icon name="filters" />}
          onClick={() => {
            const next = !pinned;
            setPinned(next);
            toast({ title: next ? 'Token pinned' : 'Token unpinned', tone: 'info' });
          }}
        />
      </Stage>
    </>
  );
}

const TONE_LABELS: Readonly<Record<StatusTone, string>> = {
  neutral: 'Draft',
  info: 'In review',
  success: 'Published',
  warning: 'Deprecated',
  danger: 'Removed',
};

export function BadgeSpecimen() {
  return (
    <Stage label="Badge specimen">
      {TONES.map((tone) => (
        <Badge key={tone} tone={tone}>
          {TONE_LABELS[tone]}
        </Badge>
      ))}
    </Stage>
  );
}

const ALERT_COPY: Readonly<Record<StatusTone, { title: string; body: string }>> = {
  neutral: {
    title: 'Token set saved as draft',
    body: 'Drafts stay private until you publish them.',
  },
  info: {
    title: 'A new token version is available',
    body: 'Version 2.1 adds compact density values.',
  },
  success: {
    title: 'Token set published',
    body: 'Every contrast pair passed in all four themes.',
  },
  warning: {
    title: 'Two tokens are deprecated',
    body: 'Run the migration codemod before the next release.',
  },
  danger: {
    title: 'Publishing failed',
    body: 'The contrast check failed for two pairs. Fix them and try again.',
  },
};

export function AlertSpecimen() {
  const { toast } = useToast();
  const [tone, setTone] = useState<StatusTone>('success');
  const [dismissible, setDismissible] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  return (
    <>
      <Controls>
        <ToggleGroup
          label="Tone"
          size="sm"
          options={options(TONES)}
          value={tone}
          onValueChange={(next) => {
            pick(TONES, setTone)(next);
            setDismissed(false);
          }}
        />
        <Switch label="Action & dismiss" checked={dismissible} onCheckedChange={setDismissible} />
      </Controls>
      <Stage label="Alert specimen">
        <div className={styles.fill}>
          {dismissed ? (
            <Button variant="secondary" size="sm" onClick={() => setDismissed(false)}>
              Show alert again
            </Button>
          ) : (
            <Alert
              tone={tone}
              title={ALERT_COPY[tone].title}
              action={
                dismissible ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => toast({ title: 'Opened release report', tone: 'info' })}
                  >
                    View report
                  </Button>
                ) : undefined
              }
              onDismiss={dismissible ? () => setDismissed(true) : undefined}
            >
              {ALERT_COPY[tone].body}
            </Alert>
          )}
        </div>
      </Stage>
    </>
  );
}

export function ToastSpecimen() {
  const { toast } = useToast();
  const [tone, setTone] = useState<StatusTone>('success');
  return (
    <>
      <Controls>
        <ToggleGroup
          label="Tone"
          size="sm"
          options={options(TONES)}
          value={tone}
          onValueChange={pick(TONES, setTone)}
        />
      </Controls>
      <Stage label="Toast specimen">
        <Button
          variant="primary"
          onClick={() =>
            toast({ title: ALERT_COPY[tone].title, description: ALERT_COPY[tone].body, tone })
          }
        >
          Show notification
        </Button>
      </Stage>
      <p className={styles.note}>
        Notifications appear in the page&apos;s single live region, so they follow the page theme
        rather than the specimen theme.
      </p>
    </>
  );
}

const SPACING_ROWS = [
  { token: '--bound-space-1', value: '0.25rem', px: 4 },
  { token: '--bound-space-2', value: '0.5rem', px: 8 },
  { token: '--bound-space-3', value: '0.75rem', px: 12 },
  { token: '--bound-space-4', value: '1rem', px: 16 },
  { token: '--bound-space-6', value: '1.5rem', px: 24 },
  { token: '--bound-space-8', value: '2rem', px: 32 },
] as const;

export function TableSpecimen() {
  const [sticky, setSticky] = useState(false);
  return (
    <>
      <Controls>
        <Switch label="Sticky header" checked={sticky} onCheckedChange={setSticky} />
      </Controls>
      <Stage label="Table specimen">
        <div className={styles.fill}>
          <Table caption="Spacing scale" stickyHeader={sticky}>
            <thead>
              <tr>
                <th scope="col">Token</th>
                <th scope="col">Value</th>
                <th scope="col" className={styles.numeric}>
                  Pixels
                </th>
              </tr>
            </thead>
            <tbody>
              {SPACING_ROWS.map((row) => (
                <tr key={row.token}>
                  <td>
                    <code>{row.token}</code>
                  </td>
                  <td>
                    <code>{row.value}</code>
                  </td>
                  <td className={styles.numeric}>{row.px}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      </Stage>
    </>
  );
}
