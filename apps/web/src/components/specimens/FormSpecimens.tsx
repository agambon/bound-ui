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
} from '@bound/ui';
import { SIZES, type ControlSize } from '@bound/contracts/literals';
import { options, pick } from './options';
import { Controls, Readout, Stage } from './Stage';
import styles from './Specimens.module.css';

export const CATEGORY_OPTIONS = [
  { value: 'color', label: 'Color' },
  { value: 'spacing', label: 'Spacing' },
  { value: 'typography', label: 'Typography' },
  { value: 'radius', label: 'Radius' },
  { value: 'elevation', label: 'Elevation' },
  { value: 'motion', label: 'Motion' },
  { value: 'density', label: 'Density', disabled: true },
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

const INPUT_TYPES = ['text', 'search', 'email', 'number'] as const;
type InputType = (typeof INPUT_TYPES)[number];

export function InputSpecimen() {
  const [type, setType] = useState<InputType>('search');
  const [disabled, setDisabled] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [value, setValue] = useState('');
  return (
    <>
      <Controls>
        <ToggleGroup
          label="Type"
          size="sm"
          options={options(INPUT_TYPES)}
          value={type}
          onValueChange={pick(INPUT_TYPES, setType)}
        />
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
  const [disabled, setDisabled] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [value, setValue] = useState('Adds compact density values for table rows and controls.');
  return (
    <>
      <Controls>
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
  const [disabled, setDisabled] = useState(false);
  return (
    <>
      <Controls>
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="Checkbox specimen">
        <div className={styles.formColumn}>
          <Checkbox
            label="Include deprecated tokens in the export"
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
  const [disabled, setDisabled] = useState(false);
  return (
    <>
      <Controls>
        <Checkbox label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="Switch specimen">
        <div className={styles.formColumn}>
          <Switch
            label="Follow the system color scheme"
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
