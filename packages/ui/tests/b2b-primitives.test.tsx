import { createElement, useState } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  Button,
  EmptyState,
  Field,
  FileUpload,
  MultiSelect,
  ThemeProvider,
  type FileUploadItem,
} from '../src/index';
import { DatePicker } from '../src/date-picker';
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
    expect(alert).toHaveTextContent('exceeds 1.0 KB limit');

    await user.click(screen.getByRole('button', { name: 'Remove invoice-q1.pdf' }));
    expect(onRemove).toHaveBeenCalledWith('1');
  });

  it('navigates DatePicker calendar grid via keyboard, respects min/max, and supports Clear', async () => {
    const onChange = vi.fn();
    function Harness() {
      const [val, setVal] = useState<string | null>('2026-06-15');
      return (
        <ThemeProvider>
          <Field description="Billing cycle deadline.">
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

    const { user } = renderUi(createElement(Harness));
    const trigger = screen.getByRole('button', { name: /Due date/ });
    expect(trigger).toHaveTextContent('Jun 15, 2026');

    await user.click(trigger);
    const grid = await screen.findByRole('grid', { name: 'June 2026' });
    expect(grid).toBeInTheDocument();

    const jun9 = grid.querySelector<HTMLButtonElement>('button[data-date="2026-06-09"]')!;
    expect(jun9).toBeDisabled();

    const jun15 = grid.querySelector<HTMLButtonElement>('button[data-date="2026-06-15"]')!;
    jun15.focus();
    await user.keyboard('{ArrowRight}');
    const jun16 = grid.querySelector<HTMLButtonElement>('button[data-date="2026-06-16"]')!;
    await waitFor(() => expect(jun16).toHaveFocus());
    await user.keyboard('{Enter}');

    await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
    expect(onChange).toHaveBeenLastCalledWith('2026-06-16');
    expect(trigger).toHaveTextContent('Jun 16, 2026');

    await user.click(trigger);
    await user.click(await screen.findByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(trigger).toHaveTextContent('Select date');
  });
});
