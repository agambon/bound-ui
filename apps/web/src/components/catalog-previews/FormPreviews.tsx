import type { ReactNode } from 'react';
import type { ComponentId } from '@boundui/contracts/literals';
import {
  Checkbox,
  CheckboxGroup,
  Combobox,
  Field,
  Fieldset,
  FileUpload,
  Input,
  MultiSelect,
  NumberField,
  RadioGroup,
  Select,
  Slider,
  Switch,
  Textarea,
  ToggleGroup,
} from '@boundui/ui';
import { DatePicker, DateRangePicker } from '@boundui/ui/date-picker';
import '@boundui/ui/date-picker/styles.css';
import styles from '../CatalogPreviews.module.css';

const NOOP = () => {};

const CATEGORY_OPTIONS = [
  { value: 'color', label: 'Color' },
  { value: 'spacing', label: 'Spacing' },
  { value: 'typography', label: 'Typography' },
] as const;

const THEME_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'high-contrast', label: 'High contrast' },
] as const;

const RADIO_OPTIONS = [
  { value: 'dtcg', label: 'DTCG JSON' },
  { value: 'css', label: 'CSS tokens' },
] as const;

const CHECKBOX_GROUP_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

const CHECKBOX_GROUP_DEFAULT = ['light'] as const;

export const FORM_PREVIEWS = {
  field: () => (
    <div className={styles.fill}>
      <Field required error="Use lowercase and hyphens.">
        <Input label="Token name" defaultValue="Brand Blue" />
      </Field>
    </div>
  ),

  fieldset: () => (
    <div className={styles.fieldsetFrame}>
      <Fieldset legend="Brand accent">
        <Input label="Hue" labelHidden defaultValue="224" />
      </Fieldset>
    </div>
  ),

  input: () => (
    <div className={styles.fill}>
      <Input label="Search tokens" placeholder="action-primary-bg" />
    </div>
  ),

  textarea: () => (
    <div className={styles.fill}>
      <Textarea label="Release notes" rows={2} defaultValue="Adds compact density." />
    </div>
  ),

  'number-field': () => (
    <div className={styles.stack}>
      <NumberField label="Base step (px)" defaultValue={4} min={2} max={16} step={2} />
    </div>
  ),

  checkbox: () => (
    <div className={styles.stack}>
      <Checkbox label="Include deprecated" defaultChecked />
      <Checkbox label="Export high contrast themes" />
    </div>
  ),

  'checkbox-group': () => (
    <div className={styles.stack}>
      <CheckboxGroup
        label="Themes"
        labelHidden
        defaultValue={CHECKBOX_GROUP_DEFAULT}
        selectAllLabel="All themes"
        options={CHECKBOX_GROUP_OPTIONS}
      />
    </div>
  ),

  'radio-group': () => (
    <div className={styles.stack}>
      <RadioGroup label="Export" labelHidden defaultValue="dtcg" options={RADIO_OPTIONS} />
    </div>
  ),

  switch: () => (
    <div className={styles.stack}>
      <Switch label="Auto-fix safe rules" defaultChecked />
      <Switch label="Watch token files" />
    </div>
  ),

  select: () => (
    <div className={styles.fill}>
      <Select label="Category" defaultValue="color" options={CATEGORY_OPTIONS} />
    </div>
  ),

  combobox: () => (
    <div className={styles.fill}>
      <Combobox label="Token group" placeholder="Type to filter" options={CATEGORY_OPTIONS} />
    </div>
  ),

  'multi-select': () => (
    <div className={styles.fill}>
      <MultiSelect
        label="Tags"
        defaultValue={['color', 'spacing']}
        options={CATEGORY_OPTIONS}
        maxVisibleTags={2}
      />
    </div>
  ),

  'file-upload': () => (
    <div className={styles.fill}>
      <FileUpload label="Receipt" accept=".pdf,.png" maxSizeBytes={5 * 1024 * 1024} />
    </div>
  ),

  'date-picker': () => (
    <div className={styles.fill}>
      <DatePicker label="Due date" defaultValue="2026-06-15" />
    </div>
  ),

  'date-range-picker': () => (
    <div className={styles.fill}>
      <DateRangePicker
        label="Billing window"
        defaultValue={{ start: '2026-06-10', end: '2026-06-18' }}
      />
    </div>
  ),

  slider: () => (
    <div className={styles.fill}>
      <Slider label="Contrast target" defaultValue={70} min={30} max={100} />
    </div>
  ),

  'toggle-group': () => (
    <ToggleGroup
      label="Preview theme"
      size="sm"
      value="light"
      onValueChange={NOOP}
      options={THEME_OPTIONS}
    />
  ),
} satisfies Partial<Record<ComponentId, () => ReactNode>>;
