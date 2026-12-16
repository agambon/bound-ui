import { useState } from 'react';
import {
  Checkbox,
  Combobox,
  Dialog,
  Field,
  Input,
  Select,
  Switch,
  Textarea,
  ToggleGroup,
} from '@boundui/ui';
import {
  SIZES,
  TOGGLE_CONTROL_LAYOUTS,
  type ControlSize,
  type ToggleControlLayout,
} from '@boundui/contracts/literals';
import { options, pick } from './options';
import { Controls, Readout, Stage } from './Stage';
import styles from './Specimens.module.css';

export const CATEGORY_OPTIONS = [
  {
    value: 'color',
    label: 'Color',
    description: 'OKLCH surfaces, inks, borders, and status tones.',
  },
  { value: 'spacing', label: 'Spacing', description: '4px rhythm scale and layout gap roles.' },
  { value: 'typography', label: 'Typography', description: 'Type scale, weights, and tracking.' },
  { value: 'radius', label: 'Radius', description: 'Corner rounding for controls and panels.' },
  { value: 'elevation', label: 'Elevation', description: 'Surface shadows and overlay z-index.' },
  {
    value: 'motion',
    label: 'Motion',
    description: 'Analytical CSS linear() springs and durations.',
  },
  {
    value: 'density',
    label: 'Density',
    description: 'Comfortable and compact control metrics.',
    disabled: true,
  },
] as const;

function labelOf(value: string): string {
  return CATEGORY_OPTIONS.find((option) => option.value === value)?.label ?? 'None';
}

export function FieldSpecimen() {
  const [showError, setShowError] = useState(true);
  const [required, setRequired] = useState(true);
  const [hideLabel, setHideLabel] = useState(false);
  const [value, setValue] = useState('Primary Action');
  return (
    <>
      <Controls>
        <Switch label="Show error" checked={showError} onCheckedChange={setShowError} />
        <Switch label="Required" checked={required} onCheckedChange={setRequired} />
        <Switch label="Hide label" checked={hideLabel} onCheckedChange={setHideLabel} />
      </Controls>
      <Stage label="Field specimen">
        <div className={styles.formColumn}>
          <Field
            required={required}
            description="Lowercase words joined by hyphens, such as action-primary-bg."
            error={showError ? 'Use lowercase letters, numbers, and hyphens only.' : undefined}
          >
            <Input
              label="Token name"
              labelHidden={hideLabel}
              value={value}
              onValueChange={setValue}
            />
          </Field>
        </div>
      </Stage>
    </>
  );
}

const SPECIMEN_INPUT_TYPES = ['text', 'search', 'email', 'number', 'date'] as const;
type SpecimenInputType = (typeof SPECIMEN_INPUT_TYPES)[number];

export function InputSpecimen() {
  const [type, setType] = useState<SpecimenInputType>('search');
  const [affix, setAffix] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [value, setValue] = useState('');
  return (
    <>
      <Controls>
        <ToggleGroup
          label="Type"
          size="sm"
          options={options(SPECIMEN_INPUT_TYPES)}
          value={type}
          onValueChange={pick(SPECIMEN_INPUT_TYPES, setType)}
        />
        <Switch label="Affix" checked={affix} onCheckedChange={setAffix} />
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
        <Switch label="Read only" checked={readOnly} onCheckedChange={setReadOnly} />
      </Controls>
      <Stage label="Input specimen">
        <div className={styles.formColumn}>
          <Input
            label="Filter tokens"
            type={type}
            value={value}
            onValueChange={setValue}
            placeholder="action-primary"
            prefix={affix && type !== 'number' && type !== 'date' ? '--bound-' : undefined}
            suffix={affix && type === 'number' ? 'ms' : undefined}
            disabled={disabled}
            readOnly={readOnly}
          />
          <Readout>
            {value ? `onValueChange received "${value}"` : 'Type to see onValueChange fire.'}
          </Readout>
        </div>
      </Stage>
    </>
  );
}

export function TextareaSpecimen() {
  const [showCount, setShowCount] = useState(true);
  const [disabled, setDisabled] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [value, setValue] = useState('Adds compact density values for table rows and controls.');
  return (
    <>
      <Controls>
        <Switch label="Show count" checked={showCount} onCheckedChange={setShowCount} />
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
        <Switch label="Read only" checked={readOnly} onCheckedChange={setReadOnly} />
      </Controls>
      <Stage label="Textarea specimen">
        <div className={styles.formColumn}>
          <Field description="Shown in the changelog for this token version.">
            <Textarea
              label="Release notes"
              value={value}
              onValueChange={setValue}
              rows={4}
              maxLength={140}
              showCount={showCount}
              disabled={disabled}
              readOnly={readOnly}
            />
          </Field>
          <Readout>{`${value.length} characters`}</Readout>
        </div>
      </Stage>
    </>
  );
}

export function CheckboxSpecimen() {
  const [checked, setChecked] = useState(true);
  const [layout, setLayout] = useState<ToggleControlLayout>('inline');
  const [showDescription, setShowDescription] = useState(true);
  const [disabled, setDisabled] = useState(false);
  return (
    <>
      <Controls>
        <ToggleGroup
          label="Layout"
          size="sm"
          options={options(TOGGLE_CONTROL_LAYOUTS)}
          value={layout}
          onValueChange={pick(TOGGLE_CONTROL_LAYOUTS, setLayout)}
        />
        <Switch
          label="Description"
          checked={showDescription}
          onCheckedChange={setShowDescription}
        />
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="Checkbox specimen">
        <div className={styles.formColumn}>
          <Checkbox
            label="Include deprecated tokens in the export"
            description={
              showDescription
                ? 'Keeps legacy aliases in tokens.dtcg.json during migration windows.'
                : undefined
            }
            layout={layout}
            checked={checked}
            onCheckedChange={setChecked}
            disabled={disabled}
          />
          <Readout>
            {checked ? 'Deprecated tokens will be exported.' : 'Deprecated tokens will be skipped.'}
          </Readout>
        </div>
      </Stage>
    </>
  );
}

export function SwitchSpecimen() {
  const [checked, setChecked] = useState(false);
  const [layout, setLayout] = useState<ToggleControlLayout>('row');
  const [showDescription, setShowDescription] = useState(true);
  const [disabled, setDisabled] = useState(false);
  return (
    <>
      <Controls>
        <ToggleGroup
          label="Layout"
          size="sm"
          options={options(TOGGLE_CONTROL_LAYOUTS)}
          value={layout}
          onValueChange={pick(TOGGLE_CONTROL_LAYOUTS, setLayout)}
        />
        <Switch
          label="Description"
          checked={showDescription}
          onCheckedChange={setShowDescription}
        />
        <Checkbox label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="Switch specimen">
        <div className={styles.formColumn}>
          <Switch
            label="Follow the system color scheme"
            description={
              showDescription
                ? 'Syncs Light and Dark surfaces automatically with OS preferences.'
                : undefined
            }
            layout={layout}
            checked={checked}
            onCheckedChange={setChecked}
            disabled={disabled}
          />
          <Readout>
            {checked ? 'On: the theme follows the OS setting.' : 'Off: the theme stays as chosen.'}
          </Readout>
        </div>
      </Stage>
    </>
  );
}

export function SelectSpecimen() {
  const [value, setValue] = useState('spacing');
  const [hideLabel, setHideLabel] = useState(false);
  const [disabled, setDisabled] = useState(false);
  return (
    <>
      <Controls>
        <Switch label="Hide label" checked={hideLabel} onCheckedChange={setHideLabel} />
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="Select specimen">
        <div className={styles.formColumn}>
          <Select
            label="Token category"
            labelHidden={hideLabel}
            options={CATEGORY_OPTIONS}
            value={value}
            onValueChange={setValue}
            disabled={disabled}
          />
          <Readout>{`Selected: ${labelOf(value)}`}</Readout>
        </div>
      </Stage>
    </>
  );
}

export function ComboboxSpecimen() {
  const [value, setValue] = useState<string | null>(null);
  const [destination, setDestination] = useState<string | null>(null);
  return (
    <>
      <Stage label="Combobox specimen">
        <div className={styles.formColumn}>
          <Combobox
            label="Token category"
            options={CATEGORY_OPTIONS}
            value={value}
            onValueChange={setValue}
            placeholder="Type to filter"
            emptyMessage="No category matches"
          />
          <Readout>{`Selected: ${value === null ? 'None' : labelOf(value)}`}</Readout>
          <Dialog
            title="Move token"
            description="Escape closes the open list first, then the dialog."
            trigger="Open inside a dialog"
            footer={{ cancelLabel: 'Close' }}
          >
            <Combobox
              label="Destination category"
              options={CATEGORY_OPTIONS}
              value={destination}
              onValueChange={setDestination}
            />
          </Dialog>
        </div>
      </Stage>
    </>
  );
}

export function ToggleGroupSpecimen() {
  const [size, setSize] = useState<ControlSize>('md');
  const [value, setValue] = useState('dark');
  return (
    <>
      <Controls>
        <ToggleGroup
          label="Size"
          size="sm"
          options={options(SIZES)}
          value={size}
          onValueChange={pick(SIZES, setSize)}
        />
      </Controls>
      <Stage label="ToggleGroup specimen">
        <div className={styles.formColumn}>
          <ToggleGroup
            label="Preview theme"
            size={size}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'high-contrast', label: 'High contrast' },
              { value: 'print', label: 'Print', disabled: true },
            ]}
            value={value}
            onValueChange={setValue}
          />
          <Readout>{`Pressed: ${value}`}</Readout>
        </div>
      </Stage>
    </>
  );
}
