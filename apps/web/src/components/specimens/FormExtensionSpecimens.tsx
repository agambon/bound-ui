import { useState } from 'react';
import {
  CheckboxGroup,
  Fieldset,
  Input,
  NumberField,
  RadioGroup,
  Slider,
  Switch,
  ToggleGroup,
} from '@boundui/ui';
import {
  FIELDSET_VARIANTS,
  ORIENTATIONS,
  THEME_META,
  THEME_MODES,
  type FieldsetVariant,
  type Orientation,
} from '@boundui/contracts/literals';
import { options, pick } from './options';
import { Controls, Readout, Stage } from './Stage';
import styles from './Specimens.module.css';

const EXPORT_FORMAT_OPTIONS = [
  { value: 'dtcg', label: 'DTCG JSON' },
  { value: 'css', label: 'CSS variables' },
  { value: 'ts', label: 'TypeScript literals' },
] as const;

const THEME_CHECKBOX_OPTIONS = THEME_MODES.map((value) => ({
  value,
  label: THEME_META[value].label,
}));

function exportFormatLabel(value: string): string {
  return EXPORT_FORMAT_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

function themeOptionLabel(value: string): string {
  return THEME_CHECKBOX_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

function formatChroma(value: number): string {
  return (value / 100).toFixed(2);
}

export function RadioGroupSpecimen() {
  const [orientation, setOrientation] = useState<Orientation>('vertical');
  const [disabled, setDisabled] = useState(false);
  const [value, setValue] = useState('dtcg');

  return (
    <>
      <Controls>
        <ToggleGroup
          label="Orientation"
          size="sm"
          options={options(ORIENTATIONS)}
          value={orientation}
          onValueChange={pick(ORIENTATIONS, setOrientation)}
        />
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="RadioGroup specimen">
        <div className={styles.formColumn}>
          <RadioGroup
            label="Export format"
            options={EXPORT_FORMAT_OPTIONS}
            value={value}
            onValueChange={setValue}
            orientation={orientation}
            disabled={disabled}
          />
          <Readout>{`Selected: ${exportFormatLabel(value)}`}</Readout>
        </div>
      </Stage>
    </>
  );
}

export function CheckboxGroupSpecimen() {
  const [showSelectAll, setShowSelectAll] = useState(true);
  const [values, setValues] = useState<string[]>(['light', 'dark']);

  return (
    <>
      <Controls>
        <Switch
          label="Show Select all"
          checked={showSelectAll}
          onCheckedChange={setShowSelectAll}
        />
      </Controls>
      <Stage label="CheckboxGroup specimen">
        <div className={styles.formColumn}>
          <CheckboxGroup
            label="Themes to verify"
            selectAllLabel={showSelectAll ? 'All themes' : undefined}
            options={THEME_CHECKBOX_OPTIONS}
            value={values}
            onValueChange={setValues}
          />
          <Readout>
            {values.length === 0
              ? 'Selected: None'
              : `Selected (${values.length}/${THEME_CHECKBOX_OPTIONS.length}): ${values
                  .map(themeOptionLabel)
                  .join(', ')}`}
          </Readout>
        </div>
      </Stage>
    </>
  );
}

export function FieldsetSpecimen() {
  const [variant, setVariant] = useState<FieldsetVariant>('boxed');
  const [disabled, setDisabled] = useState(false);
  const [prefix, setPrefix] = useState('--bound-');
  const [scope, setScope] = useState('acme');

  return (
    <>
      <Controls>
        <ToggleGroup
          label="Variant"
          size="sm"
          options={options(FIELDSET_VARIANTS)}
          value={variant}
          onValueChange={pick(FIELDSET_VARIANTS, setVariant)}
        />
        <Switch label="Disable section" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="Fieldset specimen">
        <div className={styles.formColumn}>
          <div>
            <Fieldset
              legend="Token prefix"
              description="Controls the CSS variable prefix generated for your fork."
              variant={variant}
              disabled={disabled}
            >
              <Input label="CSS variable prefix" value={prefix} onValueChange={setPrefix} />
              <Input label="Brand scope" value={scope} onValueChange={setScope} />
            </Fieldset>
          </div>
        </div>
      </Stage>
    </>
  );
}

export function NumberFieldSpecimen() {
  const [disabled, setDisabled] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [value, setValue] = useState<number | null>(4);

  return (
    <>
      <Controls>
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
        <Switch label="Read only" checked={readOnly} onCheckedChange={setReadOnly} />
      </Controls>
      <Stage label="NumberField specimen">
        <div className={styles.formColumn}>
          <NumberField
            label="Base spacing step (px)"
            value={value}
            onValueChange={setValue}
            min={2}
            max={16}
            step={2}
            disabled={disabled}
            readOnly={readOnly}
          />
          <Readout>{value === null ? 'Value: empty' : `Current step: ${value}px`}</Readout>
        </div>
      </Stage>
    </>
  );
}

export function SliderSpecimen() {
  const [showValue, setShowValue] = useState(true);
  const [disabled, setDisabled] = useState(false);
  const [value, setValue] = useState(14);

  return (
    <>
      <Controls>
        <Switch label="Show value" checked={showValue} onCheckedChange={setShowValue} />
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="Slider specimen">
        <div className={styles.formColumn}>
          <div>
            <Slider
              label="Chroma ceiling"
              value={value}
              onValueChange={setValue}
              min={0}
              max={40}
              step={2}
              showValue={showValue}
              disabled={disabled}
              formatValue={formatChroma}
            />
          </div>
          <Readout>{`Chroma ceiling: ${formatChroma(value)}`}</Readout>
        </div>
      </Stage>
    </>
  );
}
