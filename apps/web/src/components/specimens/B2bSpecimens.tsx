import { useState } from 'react';
import {
  Button,
  EmptyState,
  Field,
  FileUpload,
  MultiSelect,
  Switch,
  TagGroup,
  type FileUploadItem,
  type TagItem,
} from '@boundui/ui';
import {
  DatePicker,
  DateRangePicker,
  type DateRange,
  type DateRangePreset,
} from '@boundui/ui/date-picker';
import '@boundui/ui/date-picker/styles.css';
import { Icon } from '../Icon';
import { Controls, Readout, Stage } from './Stage';
import styles from './Specimens.module.css';

const TEAM_OPTIONS = [
  { value: 'eng', label: 'Engineering', description: 'Core platform maintainers' },
  { value: 'design', label: 'Design Systems', description: 'Tokens and visual craft' },
  { value: 'security', label: 'Security', description: 'Policy and audit approvals' },
  { value: 'ops', label: 'Operations', description: 'Release deployment leads' },
] as const;

const INITIAL_FILES: readonly FileUploadItem[] = [
  { id: 'spec-1', name: 'q2-token-audit.pdf', size: 184_320, progress: 100, status: 'complete' },
  { id: 'spec-2', name: 'billing-export.csv', size: 42_190, progress: 62, status: 'uploading' },
];

export function EmptyStateSpecimen() {
  const [compact, setCompact] = useState(false);
  const [withIcon, setWithIcon] = useState(true);
  const [resetCount, setResetCount] = useState(0);

  return (
    <>
      <Controls>
        <Switch label="Compact padding" checked={compact} onCheckedChange={setCompact} />
        <Switch label="Show icon" checked={withIcon} onCheckedChange={setWithIcon} />
      </Controls>
      <Stage label="EmptyState specimen">
        <div className={styles.formColumn}>
          <EmptyState
            icon={withIcon ? <Icon name="search" /> : undefined}
            title="No invoices match your filters"
            description="Reset the status or date filter to inspect every invoice in this workspace."
            compact={compact}
            action={
              <Button variant="secondary" size="sm" onClick={() => setResetCount((c) => c + 1)}>
                Reset filters
              </Button>
            }
            secondaryAction={
              <Button variant="ghost" size="sm" onClick={() => setResetCount(0)}>
                Export CSV
              </Button>
            }
          />
          <Readout>{`Filter resets triggered: ${resetCount}`}</Readout>
        </div>
      </Stage>
    </>
  );
}

export function MultiSelectSpecimen() {
  const [disabled, setDisabled] = useState(false);
  const [selected, setSelected] = useState<readonly string[]>(['eng', 'design']);

  return (
    <>
      <Controls>
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="MultiSelect specimen">
        <div className={styles.formColumn}>
          <Field description="Teams alerted when protected token sources change.">
            <MultiSelect
              label="Required reviewers"
              options={TEAM_OPTIONS}
              value={selected}
              onValueChange={setSelected}
              maxVisibleTags={3}
              disabled={disabled}
            />
          </Field>
          <Readout>
            {selected.length === 0 ? 'Selected: none' : `Selected: ${selected.join(', ')}`}
          </Readout>
        </div>
      </Stage>
    </>
  );
}

export function FileUploadSpecimen() {
  const [disabled, setDisabled] = useState(false);
  const [items, setItems] = useState<readonly FileUploadItem[]>(INITIAL_FILES);

  return (
    <>
      <Controls>
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="FileUpload specimen">
        <div className={styles.formColumn}>
          <Field description="Validates file type, 5 MB limit, and 4-file maximum before upload.">
            <FileUpload
              label="Compliance attachments"
              accept=".pdf,.csv,.png"
              multiple
              maxSizeBytes={5 * 1024 * 1024}
              maxFiles={4}
              files={items}
              disabled={disabled}
              onFilesAdded={(added) => {
                setItems((prev) => [
                  ...prev,
                  ...added.map((file, idx) => ({
                    id: `${file.name}-${Date.now()}-${idx}`,
                    name: file.name,
                    size: file.size,
                    progress: 100,
                    status: 'complete' as const,
                  })),
                ]);
              }}
              onFileRemove={(id) => setItems((prev) => prev.filter((item) => item.id !== id))}
            />
          </Field>
          <Readout>{`Queued files: ${items.length}`}</Readout>
        </div>
      </Stage>
    </>
  );
}

export function DatePickerSpecimen() {
  const [disabled, setDisabled] = useState(false);
  const [date, setDate] = useState<string | null>('2026-06-15');

  return (
    <>
      <Controls>
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="DatePicker specimen">
        <div className={styles.formColumn}>
          <Field description="Last day to merge changes before the release lock.">
            <DatePicker
              label="Release freeze date"
              value={date}
              onValueChange={setDate}
              min="2026-01-01"
              max="2027-12-31"
              disabled={disabled}
            />
          </Field>
          <Readout>{`ISO value: ${date ?? 'none'}`}</Readout>
        </div>
      </Stage>
    </>
  );
}

const INITIAL_FILTER_TAGS: readonly TagItem[] = [
  { value: 'status:overdue', label: 'Status: Overdue', tone: 'danger' },
  { value: 'vendor:acme', label: 'Vendor: Acme', tone: 'info' },
  { value: 'tier:enterprise', label: 'Tier: Enterprise', tone: 'success' },
  { value: 'region:eu', label: 'Region: EU', tone: 'neutral' },
];

export function TagGroupSpecimen() {
  const [disabled, setDisabled] = useState(false);
  const [items, setItems] = useState<readonly TagItem[]>(INITIAL_FILTER_TAGS);

  return (
    <>
      <Controls>
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
        <Button
          variant="secondary"
          size="sm"
          disabled={items.length === INITIAL_FILTER_TAGS.length}
          onClick={() => setItems(INITIAL_FILTER_TAGS)}
        >
          Restore filters
        </Button>
      </Controls>
      <Stage label="TagGroup specimen">
        <div className={styles.formColumn}>
          <TagGroup
            label="Active filters"
            items={items}
            disabled={disabled}
            onRemove={(value) => setItems((prev) => prev.filter((item) => item.value !== value))}
            onClearAll={() => setItems([])}
            emptyText="No active filters"
          />
          <Readout>{`Active filters: ${items.length}`}</Readout>
        </div>
      </Stage>
    </>
  );
}

const RANGE_PRESETS: readonly DateRangePreset[] = [
  { label: 'Jun 8 to 14', value: { start: '2026-06-08', end: '2026-06-14' } },
  { label: 'Jun 1 to 30', value: { start: '2026-06-01', end: '2026-06-30' } },
  { label: 'Q2 2026', value: { start: '2026-04-01', end: '2026-06-30' } },
];

export function DateRangePickerSpecimen() {
  const [disabled, setDisabled] = useState(false);
  const [range, setRange] = useState<DateRange | null>({
    start: '2026-06-10',
    end: '2026-06-18',
  });

  return (
    <>
      <Controls>
        <Switch label="Disabled" checked={disabled} onCheckedChange={setDisabled} />
      </Controls>
      <Stage label="DateRangePicker specimen">
        <div className={styles.formColumn}>
          <Field description="Select a reporting window or choose a preset.">
            <DateRangePicker
              label="Reporting window"
              value={range}
              onValueChange={setRange}
              min="2026-01-01"
              max="2027-12-31"
              presets={RANGE_PRESETS}
              disabled={disabled}
            />
          </Field>
          <Readout>{`ISO range: ${range ? `${range.start} to ${range.end}` : 'none'}`}</Readout>
        </div>
      </Stage>
    </>
  );
}
