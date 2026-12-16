import { use, useState } from 'react';
import {
  AlertDialog,
  Badge,
  Button,
  Combobox,
  CommandPalette,
  Dialog,
  Drawer,
  IconButton,
  Input,
  Menu,
  Popover,
  Switch,
  Tabs,
  ToggleGroup,
  Tooltip,
  useToast,
} from '@boundui/ui';
import {
  ALERT_DIALOG_CONFIRM_VARIANTS,
  DIALOG_SIZES,
  DRAWER_SIDES,
  POPOVER_ALIGNS,
  POPOVER_SIDES,
  type AlertDialogConfirmVariant,
  type DialogSize,
  type DrawerSide,
  type PopoverAlign,
  type PopoverSide,
} from '@boundui/contracts/literals';
import { Icon } from '../Icon';
import { CATEGORY_OPTIONS } from './FormSpecimens';
import { options, pick } from './options';
import { Controls, Readout, SpecimenContext, Stage } from './Stage';
import styles from './Specimens.module.css';

const PENDING_MS = 1500;

export function DialogSpecimen() {
  const { toast } = useToast();
  const [size, setSize] = useState<DialogSize>('md');
  const [name, setName] = useState('Brand refresh');
  const [category, setCategory] = useState<string | null>(null);
  return (
    <>
      <Controls>
        <ToggleGroup
          label="Size"
          size="sm"
          options={options(DIALOG_SIZES)}
          value={size}
          onValueChange={pick(DIALOG_SIZES, setSize)}
        />
      </Controls>
      <Stage label="Dialog specimen">
        <Dialog
          size={size}
          title="Rename token set"
          description="Escape closes an open category list first, then the dialog, and focus returns to the trigger."
          trigger="Rename token set"
          footer={{
            primaryAction: {
              label: 'Save',
              closesDialog: true,
              onClick: () => toast({ title: `Renamed to ${name}`, tone: 'success' }),
            },
            cancelLabel: 'Cancel',
          }}
        >
          <div className={styles.formColumn}>
            <Input label="Name" value={name} onValueChange={setName} />
            <Combobox
              label="Category"
              options={CATEGORY_OPTIONS}
              value={category}
              onValueChange={setCategory}
              placeholder="Select a category"
            />
          </div>
        </Dialog>
      </Stage>
    </>
  );
}

export function AlertDialogSpecimen() {
  const { toast } = useToast();
  const [confirmVariant, setConfirmVariant] = useState<AlertDialogConfirmVariant>('destructive');
  const [shouldFail, setShouldFail] = useState(false);
  const [deleted, setDeleted] = useState(0);

  const confirmDelete = () =>
    new Promise<void>((resolve, reject) => {
      setTimeout(() => {
        if (shouldFail) {
          reject(new Error('The server rejected the delete. Try again or cancel.'));
          return;
        }
        setDeleted((count) => count + 1);
        toast({
          title: confirmVariant === 'primary' ? 'Release published' : 'Token set deleted',
          tone: 'success',
        });
        resolve();
      }, PENDING_MS);
    });

  return (
    <>
      <Controls>
        <ToggleGroup
          label="Confirm variant"
          size="sm"
          options={options(ALERT_DIALOG_CONFIRM_VARIANTS)}
          value={confirmVariant}
          onValueChange={pick(ALERT_DIALOG_CONFIRM_VARIANTS, setConfirmVariant)}
        />
        <Switch
          label="Make the request fail"
          checked={shouldFail}
          onCheckedChange={setShouldFail}
        />
      </Controls>
      <Stage label="AlertDialog specimen">
        <div className={styles.formColumn}>
          <AlertDialog
            confirmVariant={confirmVariant}
            title={
              confirmVariant === 'primary'
                ? 'Publish Brand refresh to production?'
                : 'Delete the Brand refresh token set?'
            }
            description={
              confirmVariant === 'primary'
                ? 'This updates 18 scoped tokens for all active workspaces.'
                : 'This removes 18 scoped tokens. Components that read them fall back to the protected palette.'
            }
            confirmLabel={confirmVariant === 'primary' ? 'Publish tokens' : 'Delete token set'}
            cancelLabel="Cancel"
            trigger={confirmVariant === 'primary' ? 'Publish tokens' : 'Delete token set'}
            triggerVariant={confirmVariant}
            onConfirm={confirmDelete}
          />
          <Readout>
            {deleted === 0
              ? 'Focus starts on Cancel. Confirming locks the dialog for 1.5 seconds while the request runs.'
              : `Confirmed ${deleted} time${deleted === 1 ? '' : 's'} in this session.`}
          </Readout>
        </div>
      </Stage>
    </>
  );
}

export function DrawerSpecimen() {
  const { toast } = useToast();
  const { dir } = use(SpecimenContext);
  const [side, setSide] = useState<DrawerSide>('end');
  const isRtl = dir === 'rtl';
  return (
    <>
      <Controls>
        <div className={styles.controlGroup}>
          <span className={styles.controlLabel} aria-hidden="true">
            Side
          </span>
          <ToggleGroup
            label="Side"
            size="sm"
            options={options(DRAWER_SIDES)}
            value={side}
            onValueChange={pick(DRAWER_SIDES, setSide)}
          />
        </div>
      </Controls>
      <Stage label="Drawer specimen">
        <Drawer
          side={side}
          title={isRtl ? 'Token details' : '--bound-action-primary-bg'}
          description={
            isRtl
              ? 'Primary action background, protected tier'
              : 'Primary action background, protected tier.'
          }
          trigger="Open token details"
          footer={{
            primaryAction: {
              label: 'Copy CSS var',
              closesDialog: true,
              onClick: () => toast({ title: 'Copied --bound-action-primary-bg', tone: 'success' }),
            },
            cancelLabel: 'Close',
          }}
        >
          <dl className={styles.facts}>
            {isRtl ? (
              <div>
                <dt>Token</dt>
                <dd>
                  <code dir="ltr">--bound-action-primary-bg</code>
                </dd>
              </div>
            ) : null}
            <div>
              <dt>Light</dt>
              <dd>
                <code dir="ltr">oklch(0.442 0.078 224)</code>
              </dd>
            </div>
            <div>
              <dt>Dark</dt>
              <dd>
                <code dir="ltr">oklch(0.76 0.105 210)</code>
              </dd>
            </div>
            <div>
              <dt>Contrast</dt>
              <dd>
                <bdi dir="ltr">7.52:1 against action-primary-fg</bdi>
              </dd>
            </div>
          </dl>
        </Drawer>
      </Stage>
    </>
  );
}

const PALETTE_TOKENS = [
  '--bound-surface-canvas',
  '--bound-text-primary',
  '--bound-action-primary-bg',
  '--bound-focus-ring',
  '--bound-status-danger-fg',
];

export function CommandPaletteSpecimen() {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  const items = [
    ...PALETTE_TOKENS.map((token) => ({
      id: token,
      group: 'Tokens',
      label: token,
      onSelect: () => setLast(token),
    })),
    {
      id: 'export',
      group: 'Actions',
      label: 'Export DTCG JSON',
      hint: 'Download',
      onSelect: () => setLast('Export DTCG JSON'),
    },
    {
      id: 'theme',
      group: 'Actions',
      label: 'Toggle high contrast',
      onSelect: () => setLast('Toggle high contrast'),
    },
  ];
  return (
    <Stage label="CommandPalette specimen">
      <div className={styles.formColumn}>
        <Button onClick={() => setOpen(true)}>
          <Icon name="search" />
          Open command palette
        </Button>
        <CommandPalette
          open={open}
          onOpenChange={setOpen}
          items={items}
          placeholder="Search tokens and actions"
        />
        <Readout>{last ? `Ran: ${last}` : 'Arrow keys move, Enter runs, Escape closes.'}</Readout>
      </div>
    </Stage>
  );
}

export function MenuSpecimen() {
  const [last, setLast] = useState<string | null>(null);
  return (
    <Stage label="Menu specimen">
      <div className={styles.formColumn}>
        <Menu
          trigger="Token actions"
          items={[
            {
              id: 'copy',
              label: 'Copy CSS variable',
              shortcut: 'C',
              onSelect: () => setLast('Copy CSS variable'),
            },
            {
              id: 'duplicate',
              label: 'Duplicate as scoped token',
              onSelect: () => setLast('Duplicate as scoped token'),
            },
            { id: 'rename', label: 'Rename', disabled: true, onSelect: () => setLast('Rename') },
            {
              id: 'delete',
              label: 'Delete token',
              tone: 'danger',
              onSelect: () => setLast('Delete token'),
            },
          ]}
        />
        <Readout>{last ? `Selected: ${last}` : 'Open the menu and pick an action.'}</Readout>
      </div>
    </Stage>
  );
}

export function PopoverSpecimen() {
  const [side, setSide] = useState<PopoverSide>('bottom');
  const [align, setAlign] = useState<PopoverAlign>('center');
  return (
    <>
      <Controls>
        <ToggleGroup
          label="Side"
          size="sm"
          options={options(POPOVER_SIDES)}
          value={side}
          onValueChange={pick(POPOVER_SIDES, setSide)}
        />
        <ToggleGroup
          label="Align"
          size="sm"
          options={options(POPOVER_ALIGNS)}
          value={align}
          onValueChange={pick(POPOVER_ALIGNS, setAlign)}
        />
      </Controls>
      <Stage label="Popover specimen">
        <Popover
          trigger="Contrast details"
          title="action-primary-fg on action-primary-bg"
          side={side}
          align={align}
        >
          <dl className={styles.facts}>
            <div>
              <dt>WCAG 2.1</dt>
              <dd>7.52:1</dd>
            </div>
            <div>
              <dt>APCA</dt>
              <dd>Lc -90.5</dd>
            </div>
            <div>
              <dt>Grade</dt>
              <dd>
                <Badge tone="success">AAA</Badge>
              </dd>
            </div>
          </dl>
        </Popover>
      </Stage>
    </>
  );
}

export function TabsSpecimen() {
  const [value, setValue] = useState('light');
  return (
    <Stage label="Tabs specimen">
      <div className={styles.fill}>
        <Tabs
          value={value}
          onValueChange={setValue}
          items={[
            {
              value: 'light',
              label: 'Light',
              badge: 79,
              content: <p>White canvas, dark slate text, and a teal accent.</p>,
            },
            {
              value: 'dark',
              label: 'Dark',
              badge: 79,
              content: <p>Lighter neutral steps for depth, softer accents, and off white text.</p>,
            },
            {
              value: 'high-contrast',
              label: 'High contrast',
              badge: 158,
              content: <p>Every text pair reaches 7:1 and every UI edge 4.5:1.</p>,
            },
            { value: 'print', label: 'Print', disabled: true, content: <p>Not available.</p> },
          ]}
        />
      </div>
    </Stage>
  );
}

export function TooltipSpecimen() {
  const { toast } = useToast();
  return (
    <Stage label="Tooltip specimen">
      <Tooltip content="Copies var(--bound-focus-ring) to the clipboard">
        <IconButton
          label="Copy focus ring token"
          icon={<Icon name="copy" />}
          onClick={() => toast({ title: 'Copied var(--bound-focus-ring)', tone: 'success' })}
        />
      </Tooltip>
      <Tooltip content="Accessible Perceptual Contrast Algorithm lightness contrast">
        <span className={styles.term}>APCA Lc</span>
      </Tooltip>
    </Stage>
  );
}
