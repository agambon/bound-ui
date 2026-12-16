import { useState } from 'react';
import {
  Button,
  EmptyState,
  Field,
  FileUpload,
  MultiSelect,
  Switch,
  type FileUploadItem,
} from '@boundui/ui';
import { DatePicker } from '@boundui/ui/date-picker';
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
        <Switch label="Compact" checked={compact} onCheckedChange={setCompact} />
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
          <Field description="Shipped at @boundui/ui/date-picker with zero bytes in core bundles.">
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
