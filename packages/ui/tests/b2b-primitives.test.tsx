import { createElement, useState } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  Button,
  EmptyState,
  Field,
  FileUpload,
  MultiSelect,
  TagGroup,
  ThemeProvider,
  type FileUploadItem,
  type TagItem,
} from '../src/index';
import { DatePicker, DateRangePicker, type DateRange } from '../src/date-picker';
import { renderUi } from './render';

const TEAM_OPTIONS = [
  { value: 'eng', label: 'Engineering' },
  { value: 'design', label: 'Design' },
  { value: 'sec', label: 'Security' },
  { value: 'ops', label: 'Operations' },
] as const;

describe('B2B primitives: EmptyState, MultiSelect, FileUpload, and subpath DatePicker', () => {
  it('renders EmptyState with heading hierarchy and next-step actions', async () => {
    const onReset = vi.fn();
    const { user } = renderUi(
      <EmptyState
        title="No matching invoices"
        description="Clear your filters to view all invoices."
        action={<Button onClick={onReset}>Reset filters</Button>}
        secondaryAction={<Button variant="ghost">Import CSV</Button>}
      />,
    );
    expect(
      screen.getByRole('heading', { level: 3, name: 'No matching invoices' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('supports MultiSelect filtering, multi-selection, +N overflow summary, and chip removal', async () => {
    function Harness() {
      const [selected, setSelected] = useState<readonly string[]>(['eng', 'design', 'sec']);
      return (
        <Field description="Teams notified on deploys.">
          <MultiSelect
            label="Reviewers"
            options={TEAM_OPTIONS}
            value={selected}
            onValueChange={setSelected}
            maxVisibleTags={2}
          />
        </Field>
      );
    }

    const { user } = renderUi(createElement(Harness));
    expect(screen.getByText('Engineering')).toBeInTheDocument();
    expect(screen.getByText('Design')).toBeInTheDocument();
    expect(screen.getByText('+1 more')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove Engineering' }));
    expect(screen.queryByText('+1 more')).not.toBeInTheDocument();
    expect(screen.getByText('Security')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show Reviewers options' }));
    const opsOption = await screen.findByRole('option', { name: 'Operations' });
    await user.click(opsOption);
    expect(screen.getByText('+1 more')).toBeInTheDocument();
  });

  it('validates FileUpload accept and maxSizeBytes, renders per-file Progress, and removes files cleanly', async () => {
    const onValidationError = vi.fn();
    const onRemove = vi.fn();
    const items: readonly FileUploadItem[] = [
      { id: '1', name: 'invoice-q1.pdf', size: 24_576, progress: 65, status: 'uploading' },
    ];

    const { container, user } = renderUi(
      <Field error="Upload a signed receipt.">
        <FileUpload
          label="Receipts"
          accept=".pdf"
          multiple
          maxSizeBytes={1024}
          files={items}
          onFileRemove={onRemove}
          onValidationError={onValidationError}
        />
      </Field>,
    );

    expect(screen.getByText('invoice-q1.pdf')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: /Upload progress for invoice-q1.pdf/ }),
    ).toBeInTheDocument();

    const dropzone = container.querySelector<HTMLElement>('[data-invalid="true"]')!;
    const badExt = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    const tooLarge = new File([new Uint8Array(2048)], 'big.pdf', { type: 'application/pdf' });
    fireEvent.drop(dropzone, { dataTransfer: { files: [badExt, tooLarge] } });

    expect(onValidationError).toHaveBeenCalledTimes(1);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('unsupported file type');
    expect(alert).toHaveTextContent('exceeds 1 KB limit');

    await user.click(screen.getByRole('button', { name: 'Remove invoice-q1.pdf' }));
    expect(onRemove).toHaveBeenCalledWith('1');
  });

  it('navigates DatePicker calendar grid via keyboard, enforces bounds and ARIA, and supports Clear', async () => {
    const onChange = vi.fn();
    function Harness() {
      const [val, setVal] = useState<string | null>('2026-06-15');
      return (
        <ThemeProvider>
          <Field description="Billing cycle deadline." required>
            <DatePicker
              label="Due date"
              value={val}
              onValueChange={(next) => {
                setVal(next);
                onChange(next);
              }}
              min="2026-06-10"
              max="2026-06-20"
              name="dueDate"
            />
          </Field>
        </ThemeProvider>
      );
    }

    const { user, container } = renderUi(createElement(Harness));
    const trigger = screen.getByRole('button', { name: /Due date/ });
    expect(trigger).toHaveTextContent('Jun 15, 2026');
    expect(trigger).not.toHaveAttribute('aria-required');
    expect(container.querySelector<HTMLInputElement>('input[name="dueDate"]')?.value).toBe(
      '2026-06-15',
    );

    await user.click(trigger);
    const grid = await screen.findByRole('grid', { name: 'June 2026' });
    expect(grid).toBeInTheDocument();
    expect(grid.querySelectorAll('button[aria-pressed]')).toHaveLength(0);

    // Month nav buttons disable at min/max bounds so the grid never shows an empty unfocusable month.
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();

    const jun9 = grid.querySelector<HTMLButtonElement>('button[data-date="2026-06-09"]')!;
    expect(jun9).toBeDisabled();

    // Opening automatically moves focus to the anchored date without manual focus.
    const jun15 = grid.querySelector<HTMLButtonElement>('button[data-date="2026-06-15"]')!;
    await waitFor(() => expect(jun15).toHaveFocus());
    await user.keyboard('{ArrowRight}');
    const jun16 = grid.querySelector<HTMLButtonElement>('button[data-date="2026-06-16"]')!;
    await waitFor(() => expect(jun16).toHaveFocus());
    await user.keyboard('{Enter}');

    await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
    expect(onChange).toHaveBeenLastCalledWith('2026-06-16');
    expect(trigger).toHaveTextContent('Jun 16, 2026');
    expect(container.querySelector<HTMLInputElement>('input[name="dueDate"]')?.value).toBe(
      '2026-06-16',
    );

    await user.click(trigger);
    await user.click(await screen.findByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(trigger).toHaveTextContent('Select date');
  });

  it('disables DatePicker hidden inputs when disabled and flags invalid values without crashing on bad locale', () => {
    const { container } = renderUi(
      <ThemeProvider>
        <DatePicker
          label="Locked date"
          value="2026-02-30"
          locale="en_US"
          disabled
          name="lockedDate"
        />
      </ThemeProvider>,
    );
    const trigger = screen.getByRole('button', { name: /Locked date/ });
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
    const hidden = container.querySelector<HTMLInputElement>('input[name="lockedDate"]')!;
    expect(hidden).toBeDisabled();
    expect(hidden.value).toBe('');
  });

  it('removes tags via click and keyboard, recovers focus, ignores key repeat, and re-announces repeats', async () => {
    const onRemove = vi.fn();
    const onClearAll = vi.fn();
    const INITIAL: readonly TagItem[] = [
      { value: 'status', label: 'Status: Overdue', tone: 'danger' },
      { value: 'locked', label: 'Locked filter', tone: 'warning', disabled: true },
      { value: 'vendor', label: 'Vendor: Acme', tone: 'info' },
      { value: 'region', label: 'Region: EU', tone: 'neutral' },
    ];

    function Harness() {
      const [items, setItems] = useState<readonly TagItem[]>(INITIAL);
      return (
        <ThemeProvider>
          <TagGroup
            label="Active filters"
            items={items}
            onRemove={(value) => {
              onRemove(value);
              setItems((prev) => prev.filter((item) => item.value !== value));
            }}
            onClearAll={() => {
              onClearAll();
              setItems((prev) => prev.filter((item) => item.disabled));
            }}
            emptyText="No active filters"
          />
          <Button variant="secondary" onClick={() => setItems(INITIAL)}>
            Restore
          </Button>
        </ThemeProvider>
      );
    }

    const { user } = renderUi(createElement(Harness));
    const group = screen.getByRole('group', { name: 'Active filters' });
    expect(group).toBeInTheDocument();

    const firstRemove = screen.getByRole('button', { name: 'Remove Status: Overdue' });
    const thirdRemove = screen.getByRole('button', { name: 'Remove Vendor: Acme' });
    const fourthRemove = screen.getByRole('button', { name: 'Remove Region: EU' });

    // Arrow navigation skips disabled tags; Home/End jump to first/last enabled tag.
    firstRemove.focus();
    await user.keyboard('{ArrowRight}');
    expect(thirdRemove).toHaveFocus();
    await user.keyboard('{End}');
    expect(fourthRemove).toHaveFocus();
    await user.keyboard('{Home}');
    expect(firstRemove).toHaveFocus();

    // Modifier keys (Alt+ArrowRight) and auto-repeat Backspace are ignored.
    fireEvent.keyDown(firstRemove, { key: 'ArrowRight', altKey: true });
    expect(firstRemove).toHaveFocus();
    fireEvent.keyDown(firstRemove, { key: 'Backspace', repeat: true });
    expect(onRemove).not.toHaveBeenCalled();

    // Real click removal commits and recovers focus to the next enabled tag.
    await user.click(firstRemove);
    expect(onRemove).toHaveBeenCalledWith('status');
    expect(screen.queryByText('Status: Overdue')).not.toBeInTheDocument();
    await waitFor(() => expect(thirdRemove).toHaveFocus());
    expect(screen.getByRole('status')).toHaveTextContent('Removed Status: Overdue');

    // Backspace removes Vendor: Acme and moves focus forward to Region: EU.
    await user.keyboard('{Backspace}');
    expect(onRemove).toHaveBeenCalledWith('vendor');
    await waitFor(() => expect(fourthRemove).toHaveFocus());
    expect(screen.getByRole('status')).toHaveTextContent('Removed Vendor: Acme');

    // Clear all removes remaining enabled tags; Clear all disables once only disabled tags remain.
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onClearAll).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Cleared Active filters');

    // Restore and remove the exact same tag again -> announcement seq updates cleanly.
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    await user.click(screen.getByRole('button', { name: 'Remove Status: Overdue' }));
    expect(screen.getByRole('status')).toHaveTextContent('Removed Status: Overdue');
  });

  it('never falsely announces or steals focus after a rejected or deferred TagGroup removal', async () => {
    function DeferredHarness() {
      const [items, setItems] = useState<readonly TagItem[]>([
        { value: 'a', label: 'Alpha' },
        { value: 'b', label: 'Beta' },
      ]);
      return (
        <ThemeProvider>
          <TagGroup label="Filters" items={items} onRemove={() => {}} />
          <Button onClick={() => setItems((prev) => prev.filter((item) => item.value !== 'a'))}>
            External update
          </Button>
        </ThemeProvider>
      );
    }

    const { user } = renderUi(createElement(DeferredHarness));
    const removeAlpha = screen.getByRole('button', { name: 'Remove Alpha' });
    await user.click(removeAlpha);

    // No-op removal emits zero announcement.
    expect(screen.getByRole('status')).toHaveTextContent('');

    // Moving focus to an outside control cancels pending recovery even if Alpha disappears later.
    const externalBtn = screen.getByRole('button', { name: 'External update' });
    await user.click(externalBtn);
    expect(screen.queryByText('Alpha')).not.toBeInTheDocument();
    expect(externalBtn).toHaveFocus();
  });

  it('selects auto-ordered date ranges via mouse and keyboard, distinguishes preview from committed, and handles draft Clear', async () => {
    const onChange = vi.fn();

    function Harness() {
      const [range, setRange] = useState<DateRange | null>({
        start: '2026-06-10',
        end: '2026-06-14',
      });
      return (
        <ThemeProvider>
          <Field description="Billing window." required>
            <DateRangePicker
              label="Billing window"
              value={range}
              onValueChange={(next) => {
                setRange(next);
                onChange(next);
              }}
              min="2026-06-05"
              max="2026-06-25"
              presets={[
                { label: 'Mid June', value: { start: '2026-06-10', end: '2026-06-20' } },
                { label: 'Out of bounds', value: { start: '2026-06-01', end: '2026-06-10' } },
              ]}
              startName="billingStart"
              endName="billingEnd"
            />
          </Field>
        </ThemeProvider>
      );
    }

    const { user, container } = renderUi(createElement(Harness));
    const trigger = screen.getByRole('button', { name: /Billing window/ });
    expect(trigger).not.toHaveAttribute('aria-required');
    expect(trigger).toHaveTextContent('Jun 10, 2026 to Jun 14, 2026');
    expect(container.querySelector<HTMLInputElement>('input[name="billingStart"]')?.value).toBe(
      '2026-06-10',
    );
    expect(container.querySelector<HTMLInputElement>('input[name="billingEnd"]')?.value).toBe(
      '2026-06-14',
    );

    await user.click(trigger);
    const grid = await screen.findByRole('grid', { name: 'June 2026' });
    expect(grid).toHaveAttribute('aria-multiselectable', 'true');
    expect(grid.querySelectorAll('button[aria-pressed]')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Go to today' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Out of bounds' })).toBeDisabled();

    // Committed range cells expose aria-selected="true" without data-preview.
    const jun12Cell = grid
      .querySelector<HTMLButtonElement>('button[data-date="2026-06-12"]')!
      .closest('td')!;
    expect(jun12Cell).toHaveAttribute('aria-selected', 'true');

    // Reverse selection: click Jun 18 first -> preview state sets data-preview and omits aria-selected.
    const jun18Btn = grid.querySelector<HTMLButtonElement>('button[data-date="2026-06-18"]')!;
    await user.click(jun18Btn);
    expect(screen.getByText('Select end date')).toBeInTheDocument();
    expect(jun18Btn).toHaveAttribute('data-preview', 'true');
    expect(jun18Btn.closest('td')).not.toHaveAttribute('aria-selected');
    expect(jun18Btn.getAttribute('aria-label')).toContain('range start, choose an end date');
    expect(onChange).not.toHaveBeenCalled();

    // Click Jun 12 -> commits ordered 2026-06-12..2026-06-18 and updates hidden inputs.
    await user.click(grid.querySelector<HTMLButtonElement>('button[data-date="2026-06-12"]')!);
    await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
    expect(onChange).toHaveBeenLastCalledWith({ start: '2026-06-12', end: '2026-06-18' });
    expect(trigger).toHaveTextContent('Jun 12, 2026 to Jun 18, 2026');
    expect(container.querySelector<HTMLInputElement>('input[name="billingStart"]')?.value).toBe(
      '2026-06-12',
    );
    expect(container.querySelector<HTMLInputElement>('input[name="billingEnd"]')?.value).toBe(
      '2026-06-18',
    );

    // Keyboard-only range selection (arrows + Enter twice) commits cleanly.
    await user.click(trigger);
    const gridKb = await screen.findByRole('grid', { name: 'June 2026' });
    const jun12Kb = gridKb.querySelector<HTMLButtonElement>('button[data-date="2026-06-12"]')!;
    await waitFor(() => expect(jun12Kb).toHaveFocus());
    await user.keyboard('{Enter}');
    await user.keyboard('{ArrowRight}{ArrowRight}');
    const jun14Kb = gridKb.querySelector<HTMLButtonElement>('button[data-date="2026-06-14"]')!;
    await waitFor(() => expect(jun14Kb).toHaveFocus());
    expect(jun14Kb).toHaveAttribute('data-preview', 'true');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
    expect(onChange).toHaveBeenLastCalledWith({ start: '2026-06-12', end: '2026-06-14' });

    // Single-day range (clicking the same date twice) formats as a single date.
    await user.click(trigger);
    const gridSingle = await screen.findByRole('grid', { name: 'June 2026' });
    const jun15Btn = gridSingle.querySelector<HTMLButtonElement>('button[data-date="2026-06-15"]')!;
    await user.click(jun15Btn);
    await user.click(jun15Btn);
    await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
    expect(onChange).toHaveBeenLastCalledWith({ start: '2026-06-15', end: '2026-06-15' });
    expect(trigger).toHaveTextContent('Jun 15, 2026');

    // Selecting a start date then pressing Escape discards the draft without mutating the range.
    const callsBeforeEsc = onChange.mock.calls.length;
    await user.click(trigger);
    const grid2 = await screen.findByRole('grid', { name: 'June 2026' });
    await user.click(grid2.querySelector<HTMLButtonElement>('button[data-date="2026-06-17"]')!);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
    expect(onChange).toHaveBeenCalledTimes(callsBeforeEsc);
    expect(trigger).toHaveTextContent('Jun 15, 2026');

    // Preset applies immediately, marks active via aria-current on reopen, and closes popover.
    await user.click(trigger);
    await user.click(await screen.findByRole('button', { name: 'Mid June' }));
    await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
    expect(onChange).toHaveBeenLastCalledWith({ start: '2026-06-10', end: '2026-06-20' });

    await user.click(trigger);
    expect(await screen.findByRole('button', { name: 'Mid June' })).toHaveAttribute(
      'aria-current',
      'true',
    );

    // Clear resets committed range to null and placeholder.
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(trigger).toHaveTextContent('Select date range');

    // Draft-only Clear (committed is null) resets draft WITHOUT firing onValueChange(null) and stays open.
    const callsAfterClear = onChange.mock.calls.length;
    await user.click(trigger);
    const gridDraft = await screen.findByRole('grid', { name: 'June 2026' });
    await user.click(gridDraft.querySelector<HTMLButtonElement>('button[data-date="2026-06-15"]')!);
    expect(screen.getByText('Select end date')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenCalledTimes(callsAfterClear);
    expect(screen.getByRole('grid', { name: 'June 2026' })).toBeInTheDocument();
    expect(screen.getByText('Select start date')).toBeInTheDocument();
  });

  it('supports uncontrolled DateRangePicker defaultValue, safe locale fallback, and disabled hidden inputs', () => {
    const { container } = renderUi(
      <ThemeProvider>
        <DateRangePicker
          label="Export span"
          defaultValue={{ start: '2026-06-20', end: '2026-06-10' }}
          locale="en_US"
          disabled
          startName="expStart"
          endName="expEnd"
        />
      </ThemeProvider>,
    );
    const trigger = screen.getByRole('button', { name: /Export span/ });
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveTextContent('Jun 10, 2026 to Jun 20, 2026');
    const startInput = container.querySelector<HTMLInputElement>('input[name="expStart"]')!;
    const endInput = container.querySelector<HTMLInputElement>('input[name="expEnd"]')!;
    expect(startInput).toBeDisabled();
    expect(endInput).toBeDisabled();
    expect(startInput.value).toBe('2026-06-10');
    expect(endInput.value).toBe('2026-06-20');
  });

  it('supports weekStartsOn={1} in DatePicker and DateRangePicker plus lazy rolling presets resolved on open', async () => {
    const onRangeChange = vi.fn();
    let currentWindow: DateRange = { start: '2026-06-08', end: '2026-06-14' };
    const rollingFactory = vi.fn(() => currentWindow);

    const { user } = renderUi(
      <ThemeProvider>
        <DatePicker label="Monday picker" defaultValue="2026-06-17" weekStartsOn={1} />
        <DateRangePicker
          label="Rolling window"
          defaultValue={{ start: '2026-06-10', end: '2026-06-12' }}
          weekStartsOn={1}
          onValueChange={onRangeChange}
          presets={[{ label: 'Rolling 7d', value: rollingFactory }]}
        />
      </ThemeProvider>,
    );

    // Lazy preset factory is not invoked while the popover stays closed.
    expect(rollingFactory).not.toHaveBeenCalled();

    // Monday-start DatePicker places Monday first and Home/End jump to Mon Jun 15 / Sun Jun 21.
    await user.click(screen.getByRole('button', { name: /Monday picker/ }));
    const dpGrid = await screen.findByRole('grid', { name: 'June 2026' });
    const headers = Array.from(dpGrid.querySelectorAll('thead th')).map((th) =>
      th.getAttribute('abbr'),
    );
    expect(headers[0]).toBe('Monday');
    expect(headers[6]).toBe('Sunday');
    await waitFor(() =>
      expect(
        dpGrid.querySelector<HTMLButtonElement>('button[data-date="2026-06-17"]'),
      ).toHaveFocus(),
    );
    await user.keyboard('{Home}');
    await waitFor(() =>
      expect(
        dpGrid.querySelector<HTMLButtonElement>('button[data-date="2026-06-15"]'),
      ).toHaveFocus(),
    );
    await user.keyboard('{End}');
    await waitFor(() =>
      expect(
        dpGrid.querySelector<HTMLButtonElement>('button[data-date="2026-06-21"]'),
      ).toHaveFocus(),
    );
    await user.keyboard('{Escape}');

    // First open resolves rollingFactory() once -> Jun 8..14; second open after clock advance -> Jun 15..21.
    const rangeTrigger = screen.getByRole('button', { name: /Rolling window/ });
    await user.click(rangeTrigger);
    expect(rollingFactory).toHaveBeenCalledTimes(1);
    await user.click(await screen.findByRole('button', { name: 'Rolling 7d' }));
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: '2026-06-08', end: '2026-06-14' });

    currentWindow = { start: '2026-06-15', end: '2026-06-21' };
    await user.click(rangeTrigger);
    expect(rollingFactory).toHaveBeenCalledTimes(2);
    await user.click(await screen.findByRole('button', { name: 'Rolling 7d' }));
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: '2026-06-15', end: '2026-06-21' });
  });
});
