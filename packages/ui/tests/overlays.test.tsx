import { StrictMode, useState, type ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  AlertDialog,
  Button,
  Combobox,
  CommandPalette,
  Dialog,
  Drawer,
  Link,
  LinkButton,
  Menu,
  Popover,
  Select,
  Tabs,
  ThemeProvider,
  ToastProvider,
  Tooltip,
  useToast,
  type CommandItem,
} from '../src/index';
import { buttonClass } from '../src/components/button/Button';
import { renderUi } from './render';

const fruits = [
  { value: 'apple', label: 'Apple' },
  { value: 'banana', label: 'Banana' },
  { value: 'cherry', label: 'Cherry', disabled: true },
];

function deferred() {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('Dialog', () => {
  it('runs typed footer actions and closes only when closesDialog is set', async () => {
    const save = vi.fn();
    const preview = vi.fn();
    const { user } = renderUi(
      <Dialog
        title="Rename token"
        description="Names must stay unique."
        trigger="Rename"
        footer={{
          primaryAction: { label: 'Save', onClick: save, closesDialog: true },
          secondaryAction: { label: 'Preview', onClick: preview },
          cancelLabel: 'Discard',
        }}
      >
        Body copy
      </Dialog>,
    );

    await user.click(screen.getByRole('button', { name: 'Rename' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rename token' });
    expect(dialog).toHaveAccessibleDescription('Names must stay unique.');
    expect(within(dialog).getByRole('button', { name: 'Discard' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Preview' }));
    expect(preview).toHaveBeenCalledTimes(1);
    expect(dialog).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(save).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes on Escape and reports it through onOpenChange', async () => {
    const onOpenChange = vi.fn();
    const { user } = renderUi(
      <Dialog title="Settings" defaultOpen onOpenChange={onOpenChange}>
        Body
      </Dialog>,
    );
    await screen.findByRole('dialog', { name: 'Settings' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
  });

  it('accepts an external label and portals into the scoped theme host', async () => {
    render(
      <StrictMode>
        <ThemeProvider theme="dark" scoped>
          <h2 id="external-title">External heading</h2>
          <Dialog ariaLabelledBy="external-title" defaultOpen>
            Body
          </Dialog>
        </ThemeProvider>
      </StrictMode>,
    );
    const dialog = await screen.findByRole('dialog', { name: 'External heading' });
    const host = document.querySelector('[data-bound-portal-host]');
    expect(host).toHaveAttribute('data-theme', 'dark');
    expect(host?.contains(dialog)).toBe(true);
  });

  it('portals into the theme of an unscoped provider, never into the body first', async () => {
    // Records every node added directly to <body>, so a first-render popup there is caught even
    // if it moves into the host a commit later.
    const addedToBody: Node[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) addedToBody.push(...record.addedNodes);
    });
    observer.observe(document.body, { childList: true });
    const { container } = render(
      <StrictMode>
        <ThemeProvider theme="dark" density="compact">
          <Dialog title="Dark settings" defaultOpen>
            Body
          </Dialog>
        </ThemeProvider>
      </StrictMode>,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Dark settings' });
    for (const record of observer.takeRecords()) addedToBody.push(...record.addedNodes);
    observer.disconnect();

    expect(dialog.closest('[data-theme]')).toHaveAttribute('data-theme', 'dark');
    expect(dialog.closest('[data-density]')).toHaveAttribute('data-density', 'compact');
    expect(addedToBody.filter((node) => node !== container)).toEqual([]);
  });

  it.each(['sm', 'md', 'lg'] as const)('renders size="%s" dialogs cleanly', async (size) => {
    renderUi(
      <Dialog title={`Size ${size}`} size={size} defaultOpen>
        Dialog content
      </Dialog>,
    );
    const dialog = await screen.findByRole('dialog', { name: `Size ${size}` });
    if (size === 'sm') expect(dialog.className).toContain('dialogSm');
    if (size === 'lg') expect(dialog.className).toContain('dialogLg');
  });
});

describe('AlertDialog', () => {
  function renderConfirm(onConfirm: () => void | Promise<void>) {
    return renderUi(
      <AlertDialog
        defaultOpen
        title="Delete token?"
        description="Consumers will fall back to the default."
        confirmLabel="Delete"
        cancelLabel="Keep"
        onConfirm={onConfirm}
      />,
    );
  }

  it('opens as an alertdialog with focus on Cancel', async () => {
    renderConfirm(vi.fn());
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete token?' });
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Keep' })).toHaveFocus());
  });

  it('locks while an async confirm is pending, then closes on resolve', async () => {
    const pending = deferred();
    const onConfirm = vi.fn(() => pending.promise);
    const { user } = renderConfirm(onConfirm);
    const dialog = await screen.findByRole('alertdialog');
    const confirm = within(dialog).getByRole('button', { name: 'Delete' });

    await user.click(confirm);
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveAttribute('aria-busy', 'true');

    // Cancel stays focusable while pending so focus never drops to <body>, but it cannot close.
    const cancel = within(dialog).getByRole('button', { name: 'Keep' });
    expect(cancel).toHaveAttribute('aria-disabled', 'true');
    await user.click(cancel);
    expect(cancel).toHaveFocus();
    await user.tab();
    expect(document.activeElement).not.toBe(document.body);
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    await act(async () => pending.resolve());
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('treats any thenable from onConfirm as pending work', async () => {
    let settle!: () => void;
    // A non-native thenable, as returned by some data libraries or another realm's Promise.
    const thenable: PromiseLike<void> = {
      then: (onFulfilled) => {
        settle = () => onFulfilled?.(undefined);
        return thenable as PromiseLike<never>;
      },
    };
    const { user } = renderConfirm(() => thenable as unknown as Promise<void>);
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    await act(async () => settle());
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog open and shows the rejection inline', async () => {
    const pending = deferred();
    const { user } = renderConfirm(() => pending.promise);
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await act(async () => pending.reject(new Error('Token is still referenced.')));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Token is still referenced.',
    );
    const confirm = within(dialog).getByRole('button', { name: 'Delete' });
    expect(confirm).not.toHaveAttribute('aria-busy');
    expect(within(dialog).getByRole('button', { name: 'Keep' })).not.toHaveAttribute(
      'aria-disabled',
    );
  });

  it('uses primary button styling when confirmVariant="primary"', async () => {
    renderUi(
      <AlertDialog
        defaultOpen
        title="Publish release?"
        description="Consumers will receive the updated tokens."
        confirmLabel="Publish"
        confirmVariant="primary"
        cancelLabel="Cancel"
        onConfirm={vi.fn()}
      />,
    );
    const dialog = await screen.findByRole('alertdialog', { name: 'Publish release?' });
    const confirm = within(dialog).getByRole('button', { name: 'Publish' });
    expect(confirm.className).toBe(buttonClass('primary', 'md'));
  });
});

describe('Drawer', () => {
  it('opens from its trigger and closes from the header button', async () => {
    const { user } = renderUi(
      <Drawer title="Filters" description="Narrow the list." trigger="Open filters" side="left">
        Drawer body
      </Drawer>,
    );
    await user.click(screen.getByRole('button', { name: 'Open filters' }));
    const drawer = await screen.findByRole('dialog', { name: 'Filters' });
    expect(drawer).toHaveTextContent('Drawer body');
    await user.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('renders typed footer actions and closes when closesDialog is set', async () => {
    const onSave = vi.fn();
    const onReset = vi.fn();
    const { user } = renderUi(
      <Drawer
        title="Inspector"
        trigger="Open inspector"
        footer={{
          primaryAction: { label: 'Apply', onClick: onSave, closesDialog: true },
          secondaryAction: { label: 'Reset', onClick: onReset },
          cancelLabel: 'Discard',
        }}
      >
        Inspector fields
      </Drawer>,
    );

    await user.click(screen.getByRole('button', { name: 'Open inspector' }));
    const drawer = await screen.findByRole('dialog', { name: 'Inspector' });
    expect(within(drawer).getByRole('button', { name: 'Discard' })).toBeInTheDocument();

    await user.click(within(drawer).getByRole('button', { name: 'Reset' }));
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(drawer).toBeInTheDocument();

    await user.click(within(drawer).getByRole('button', { name: 'Apply' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('overlay trigger styling', () => {
  const confirm = {
    title: 'Revoke key?',
    description: 'Apps using it stop working.',
    confirmLabel: 'Revoke',
    cancelLabel: 'Keep',
    onConfirm: () => undefined,
  };

  it('uses the documented Button variant and size by default', () => {
    renderUi(
      <>
        <Dialog title="Edit" trigger="Edit">
          Body
        </Dialog>
        <Drawer title="Details" trigger="Details">
          Body
        </Drawer>
        <AlertDialog {...confirm} trigger="Revoke key" />
      </>,
    );
    const classOf = (name: string) => screen.getByRole('button', { name }).className;
    expect(classOf('Edit')).toBe(buttonClass('secondary', 'md'));
    expect(classOf('Details')).toBe(buttonClass('secondary', 'md'));
    expect(classOf('Revoke key')).toBe(buttonClass('destructive', 'md'));
  });

  it('applies a custom triggerVariant and triggerSize and still opens', async () => {
    const { user } = renderUi(
      <>
        <Dialog title="Edit" trigger="Edit" triggerVariant="primary" triggerSize="lg">
          Body
        </Dialog>
        <Drawer title="Details" trigger="Details" triggerVariant="ghost" triggerSize="sm">
          Body
        </Drawer>
        <AlertDialog {...confirm} trigger="Revoke key" triggerVariant="ghost" triggerSize="sm" />
        <Menu
          trigger="Actions"
          triggerVariant="ghost"
          triggerSize="sm"
          items={[{ id: 'a', label: 'Archive', onSelect: vi.fn() }]}
        />
        <Popover title="Info" trigger="More info" triggerVariant="primary" triggerSize="sm">
          Details
        </Popover>
      </>,
    );
    const button = (name: string) => screen.getByRole('button', { name });
    expect(button('Edit').className).toBe(buttonClass('primary', 'lg'));
    expect(button('Details').className).toBe(buttonClass('ghost', 'sm'));
    expect(button('Revoke key').className).toBe(buttonClass('ghost', 'sm'));
    expect(button('Actions').className).toBe(buttonClass('ghost', 'sm'));
    expect(button('More info').className).toBe(buttonClass('primary', 'sm'));

    await user.click(button('Revoke key'));
    expect(await screen.findByRole('alertdialog', { name: 'Revoke key?' })).toBeInTheDocument();
  });

  it('supports icon-only triggers on Menu and Popover, menu separators, and Dialog form submission', async () => {
    const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
    const onDelete = vi.fn();
    const { user } = renderUi(
      <>
        <Menu
          trigger={<svg aria-hidden="true" />}
          triggerIconOnly
          triggerLabel="Row actions"
          triggerVariant="ghost"
          triggerSize="sm"
          items={[
            { id: 'edit', label: 'Edit', onSelect: vi.fn() },
            {
              id: 'delete',
              label: 'Delete',
              tone: 'danger',
              separatorBefore: true,
              onSelect: onDelete,
            },
          ]}
        />
        <Popover
          trigger={<svg aria-hidden="true" />}
          triggerIconOnly
          triggerLabel="Contrast info"
          triggerVariant="ghost"
          triggerSize="sm"
        >
          7.52:1 AAA
        </Popover>
        <Dialog
          title="Invite member"
          trigger="Invite"
          footer={{
            primaryAction: { label: 'Send invite', type: 'submit', form: 'dialog-invite-form' },
          }}
        >
          <form
            id="dialog-invite-form"
            onSubmit={(event) => onSubmit(event.nativeEvent as SubmitEvent)}
          />
        </Dialog>
      </>,
    );

    const menuTrigger = screen.getByRole('button', { name: 'Row actions' });
    expect(menuTrigger.className).toBe(buttonClass('ghost', 'sm', true));
    await user.click(menuTrigger);
    expect(await screen.findByRole('separator')).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledTimes(1);

    const popoverTrigger = screen.getByRole('button', { name: 'Contrast info' });
    expect(popoverTrigger.className).toBe(buttonClass('ghost', 'sm', true));
    await user.click(popoverTrigger);
    expect(await screen.findByRole('dialog', { name: 'Contrast info' })).toHaveTextContent(
      '7.52:1 AAA',
    );
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Invite' }));
    const dialog = await screen.findByRole('dialog', { name: 'Invite member' });
    const submitBtn = within(dialog).getByRole('button', { name: 'Send invite' });
    expect(submitBtn).toHaveAttribute('type', 'submit');
    expect(submitBtn).toHaveAttribute('form', 'dialog-invite-form');
    await user.click(submitBtn);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('Select', () => {
  it('shows the placeholder, then reports the chosen option', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <Select
        label="Fruit"
        options={fruits}
        placeholder="Pick a fruit"
        onValueChange={onValueChange}
      />,
    );
    const trigger = screen.getByRole('combobox', { name: 'Fruit' });
    expect(trigger).toHaveTextContent('Pick a fruit');
    await user.click(trigger);
    await user.click(await screen.findByRole('option', { name: 'Banana' }));
    expect(onValueChange).toHaveBeenCalledWith('banana');
    await waitFor(() => expect(trigger).toHaveTextContent('Banana'));
  });

  it('renders secondary option descriptions and still selects by value', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <Select
        label="Plan"
        options={[
          { value: 'usd', label: 'USD', description: 'United States dollar' },
          { value: 'eur', label: 'EUR', description: 'Euro' },
        ]}
        onValueChange={onValueChange}
      />,
    );
    await user.click(screen.getByRole('combobox', { name: 'Plan' }));
    const option = await screen.findByRole('option', { name: /USD/ });
    expect(option).toHaveTextContent('United States dollar');
    await user.click(option);
    expect(onValueChange).toHaveBeenCalledWith('usd');
  });
});

describe('Combobox', () => {
  it('filters as the user types and shows the empty message', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <Combobox
        label="Fruit"
        options={fruits}
        emptyMessage="No fruit found"
        onValueChange={onValueChange}
      />,
    );
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    await user.type(input, 'ban');
    const listbox = await screen.findByRole('listbox');
    // Base UI rewires ARIA while the popup is open; the aria-labelledby name must survive it.
    expect(input).toHaveAccessibleName('Fruit');
    expect(
      within(listbox)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Banana']);
    await user.click(within(listbox).getByRole('option', { name: 'Banana' }));
    expect(onValueChange).toHaveBeenCalledWith('banana');

    await user.clear(input);
    await user.type(input, 'zzz');
    expect(await screen.findByText('No fruit found')).toBeInTheDocument();
  });

  it('closes only its own popup on Escape inside a Dialog', async () => {
    const { user } = renderUi(
      <Dialog title="Pick" defaultOpen>
        <Combobox label="Fruit" options={fruits} />
      </Dialog>,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Pick' });
    await user.type(within(dialog).getByRole('combobox', { name: 'Fruit' }), 'a');
    expect(await screen.findByRole('listbox')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(screen.getByRole('dialog', { name: 'Pick' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  function ControlledInDialog({ onValue }: { onValue: (value: string | null) => void }) {
    const [value, setValue] = useState<string | null>(null);
    return (
      <Dialog title="Pick" defaultOpen>
        <Combobox
          label="Fruit"
          options={fruits}
          value={value}
          onValueChange={(next) => {
            onValue(next);
            setValue(next);
          }}
        />
        <output>{value ?? 'none'}</output>
      </Dialog>
    );
  }

  it('keeps a controlled selection through both Escapes and still closes the Dialog', async () => {
    const onValue = vi.fn();
    const { user } = renderUi(<ControlledInDialog onValue={onValue} />);
    const dialog = await screen.findByRole('dialog', { name: 'Pick' });
    const input = within(dialog).getByRole('combobox', { name: 'Fruit' });

    await user.type(input, 'ban');
    await user.click(await screen.findByRole('option', { name: 'Banana' }));
    expect(onValue).toHaveBeenLastCalledWith('banana');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

    await user.click(within(dialog).getByRole('button', { name: 'Show Fruit options' }));
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(screen.getByRole('dialog', { name: 'Pick' })).toBeInTheDocument();
    expect(input).toHaveValue('Banana');
    expect(within(dialog).getByText('banana')).toBeInTheDocument();

    input.focus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onValue).toHaveBeenCalledTimes(1);
    expect(onValue).not.toHaveBeenCalledWith(null);
  });

  it('reports null when the user clears the input text', async () => {
    const onValue = vi.fn();
    const { user } = renderUi(<ControlledInDialog onValue={onValue} />);
    const dialog = await screen.findByRole('dialog', { name: 'Pick' });
    const input = within(dialog).getByRole('combobox', { name: 'Fruit' });

    await user.type(input, 'app');
    await user.click(await screen.findByRole('option', { name: 'Apple' }));
    await user.clear(input);
    expect(onValue).toHaveBeenLastCalledWith(null);
    expect(within(dialog).getByText('none')).toBeInTheDocument();
  });

  it('renders secondary option descriptions while filtering by label', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <Combobox
        label="Currency"
        options={[
          { value: 'usd', label: 'USD', description: 'United States dollar' },
          { value: 'gbp', label: 'GBP', description: 'British pound' },
        ]}
        onValueChange={onValueChange}
      />,
    );
    const input = screen.getByRole('combobox', { name: 'Currency' });
    await user.type(input, 'gb');
    const option = await screen.findByRole('option', { name: /GBP/ });
    expect(option).toHaveTextContent('British pound');
    await user.click(option);
    expect(onValueChange).toHaveBeenCalledWith('gbp');
  });
});

describe('CommandPalette', () => {
  function Harness({ items }: { items: readonly CommandItem[] }) {
    const [open, setOpen] = useState(true);
    return <CommandPalette open={open} onOpenChange={setOpen} items={items} />;
  }

  it('filters, navigates with arrows, Home, and End, and runs on Enter', async () => {
    const runs: string[] = [];
    const item = (id: string, group: string, label: string): CommandItem => ({
      id,
      group,
      label,
      onSelect: () => runs.push(id),
    });
    const { user } = renderUi(
      <Harness
        items={[
          item('new', 'Create', 'New token'),
          item('dup', 'Create', 'Duplicate token'),
          item('theme', 'View', 'Toggle theme'),
        ]}
      />,
    );

    const search = await screen.findByRole('combobox', { name: 'Search commands' });
    await waitFor(() => expect(search).toHaveFocus());
    const active = () =>
      document.getElementById(search.getAttribute('aria-activedescendant') ?? '');

    expect(active()).toHaveTextContent('New token');
    await user.keyboard('{ArrowDown}');
    expect(active()).toHaveTextContent('Duplicate token');
    await user.keyboard('{End}');
    expect(active()).toHaveTextContent('Toggle theme');
    await user.keyboard('{ArrowDown}');
    expect(active()).toHaveTextContent('New token');
    await user.keyboard('{Home}');
    expect(active()).toHaveTextContent('New token');

    await user.type(search, 'zzz');
    expect(screen.getByRole('status')).toHaveTextContent('No commands match');
    await user.clear(search);
    await user.type(search, 'token');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    await user.keyboard('{ArrowDown}{Enter}');

    expect(runs).toEqual(['dup']);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('ignores the Enter that commits an IME composition', async () => {
    const onSelect = vi.fn();
    renderUi(<Harness items={[{ id: 'a', group: 'Go', label: 'Tokens', onSelect }]} />);
    const search = await screen.findByRole('combobox', { name: 'Search commands' });

    fireEvent.keyDown(search, { key: 'Enter', isComposing: true });
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('uses custom label and emptyMessage strings when provided', async () => {
    const { user } = renderUi(
      <CommandPalette
        open
        onOpenChange={vi.fn()}
        items={[{ id: 'a', group: 'Go', label: 'Tokens', onSelect: vi.fn() }]}
        placeholder="Find action"
        label="Quick switcher"
        emptyMessage="Nothing matched."
      />,
    );

    const dialog = await screen.findByRole('dialog', { name: 'Quick switcher' });
    expect(within(dialog).getByRole('listbox', { name: 'Quick switcher' })).toBeInTheDocument();
    const search = within(dialog).getByRole('combobox', { name: 'Find action' });
    expect(within(dialog).getByText('1 result')).toBeInTheDocument();
    await user.type(search, 'zzz');
    expect(within(dialog).getByRole('status')).toHaveTextContent('Nothing matched.');
    expect(within(dialog).getByText('0 results')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Clear' }));
    expect(search).toHaveValue('');
    expect(search).toHaveFocus();
    expect(within(dialog).getByText('1 result')).toBeInTheDocument();
  });

  it('closes when the header Close button is clicked', async () => {
    const { user } = renderUi(
      <Harness items={[{ id: 'a', group: 'Go', label: 'Tokens', onSelect: vi.fn() }]} />,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Command palette' });
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('Menu and Popover', () => {
  it('runs menu items and skips disabled ones', async () => {
    const archive = vi.fn();
    const remove = vi.fn();
    const { user } = renderUi(
      <Menu
        trigger="Actions"
        items={[
          { id: 'archive', label: 'Archive', shortcut: 'A', onSelect: archive },
          { id: 'delete', label: 'Delete', tone: 'danger', disabled: true, onSelect: remove },
        ]}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitem', { name: 'Delete' }));
    expect(remove).not.toHaveBeenCalled();
    await user.click(within(menu).getByRole('menuitem', { name: /Archive/ }));
    expect(archive).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('opens a titled popover from its trigger', async () => {
    const { user } = renderUi(
      <Popover trigger="Details" title="Contrast">
        AAA on white
      </Popover>,
    );
    await user.click(screen.getByRole('button', { name: 'Details' }));
    const popover = await screen.findByRole('dialog', { name: 'Contrast' });
    expect(popover).toHaveTextContent('AAA on white');
  });

  it('names an untitled popover from its text trigger', async () => {
    const { user } = renderUi(<Popover trigger="Filters">Only failing pairs</Popover>);
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    expect(await screen.findByRole('dialog', { name: 'Filters' })).toHaveTextContent(
      'Only failing pairs',
    );
  });

  it('accepts side and align placement props', async () => {
    const { user } = renderUi(
      <Popover trigger="Placement" title="Anchored" side="top" align="end">
        Placed content
      </Popover>,
    );
    await user.click(screen.getByRole('button', { name: 'Placement' }));
    expect(await screen.findByRole('dialog', { name: 'Anchored' })).toHaveTextContent(
      'Placed content',
    );
  });
});

describe('Tooltip', () => {
  it('shows plain text when its child receives keyboard focus', async () => {
    const { user } = renderUi(
      <Tooltip content="Copy token name">
        <Button>Copy</Button>
      </Tooltip>,
    );
    await user.tab();
    expect(screen.getByRole('button', { name: 'Copy' })).toHaveFocus();
    expect(await screen.findByText('Copy token name')).toBeInTheDocument();
    // The interactive child is the only Tab stop; the wrapper adds none of its own.
    await user.tab();
    expect(document.body).toHaveFocus();
  });

  it('makes non-interactive text reachable by Tab and reveals the hint on focus', async () => {
    const { user } = renderUi(<Tooltip content="Full token path">Truncated</Tooltip>);
    await user.tab();
    expect(screen.getByText('Truncated')).toHaveFocus();
    expect(await screen.findByText('Full token path')).toBeInTheDocument();
  });

  it('does not add a duplicate Tab stop around Link or LinkButton children', async () => {
    const { user } = renderUi(
      <>
        <Tooltip content="Open docs">
          <Link href="/docs/">Docs</Link>
        </Tooltip>
        <Tooltip content="Inspect tokens">
          <LinkButton href="/tokens/">Tokens</LinkButton>
        </Tooltip>
      </>,
    );
    await user.tab();
    expect(screen.getByRole('link', { name: 'Docs' })).toHaveFocus();
    expect(await screen.findByText('Open docs')).toBeInTheDocument();

    await user.tab();
    expect(screen.getByRole('link', { name: 'Tokens' })).toHaveFocus();
    expect(await screen.findByText('Inspect tokens')).toBeInTheDocument();

    await user.tab();
    expect(document.body).toHaveFocus();
  });
});

describe('ToastProvider and useToast', () => {
  function Notifier() {
    const { toast } = useToast();
    const [id, setId] = useState('');
    return (
      <>
        <Button
          onClick={() =>
            setId(
              toast({
                title: 'Token saved',
                description: 'Synced to all themes.',
                tone: 'success',
              }),
            )
          }
        >
          Notify
        </Button>
        <output>{id}</output>
      </>
    );
  }

  it('queues a toast, returns its id, and dismisses it explicitly', async () => {
    const user = userEvent.setup();
    render(
      <StrictMode>
        <ThemeProvider>
          <ToastProvider>
            <Notifier />
          </ToastProvider>
        </ThemeProvider>
      </StrictMode>,
    );
    await user.click(screen.getByRole('button', { name: 'Notify' }));
    expect(await screen.findByText('Token saved')).toBeInTheDocument();
    expect(screen.getByText('Synced to all themes.')).toBeInTheDocument();
    expect(screen.getByRole('status').textContent).not.toBe('');

    // Base UI exposes the close control once the stack is expanded by hover or focus.
    await user.hover(screen.getByText('Token saved'));
    await user.click(await screen.findByRole('button', { name: 'Dismiss notification' }));
    await waitFor(() => expect(screen.queryByText('Token saved')).not.toBeInTheDocument());
  });

  it('renders an inline action button such as Undo and closes after activating it', async () => {
    const onUndo = vi.fn();
    function ArchiveButton() {
      const { toast } = useToast();
      return (
        <Button
          onClick={() =>
            toast({
              title: 'Member archived',
              tone: 'info',
              action: { label: 'Undo', onClick: onUndo },
            })
          }
        >
          Archive
        </Button>
      );
    }
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ToastProvider>
          <ArchiveButton />
        </ToastProvider>
      </ThemeProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Archive' }));
    const undoBtn = await screen.findByRole('button', { name: 'Undo' });
    await user.click(undoBtn);
    expect(onUndo).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByText('Member archived')).not.toBeInTheDocument());
  });

  it('caps visible toasts to 3 with data-limited on overflow and supports dismiss(id)', async () => {
    function BurstHarness() {
      const { toast, dismiss } = useToast();
      const [lastId, setLastId] = useState('');
      return (
        <>
          <Button
            onClick={() => {
              let id = '';
              for (let i = 1; i <= 5; i += 1) {
                id = toast({
                  title: `Action notice ${i}`,
                  tone: 'info',
                  action: { label: `Undo ${i}`, onClick: vi.fn() },
                });
              }
              setLastId(id);
            }}
          >
            Queue five
          </Button>
          <Button onClick={() => dismiss(lastId)}>Dismiss latest</Button>
        </>
      );
    }
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ToastProvider>
          <BurstHarness />
        </ToastProvider>
      </ThemeProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Queue five' }));
    expect(await screen.findByText('Action notice 5')).toBeInTheDocument();

    const roots = Array.from(document.querySelectorAll('[role="dialog"][data-type="info"]'));
    expect(roots).toHaveLength(5);
    const activeRoots = roots.filter((el) => !el.hasAttribute('data-limited'));
    const limitedRoots = roots.filter((el) => el.hasAttribute('data-limited'));
    expect(activeRoots).toHaveLength(3);
    expect(limitedRoots).toHaveLength(2);
    for (const active of activeRoots) {
      expect(active).not.toHaveAttribute('inert');
    }

    await user.click(screen.getByRole('button', { name: 'Dismiss latest' }));
    await waitFor(() => expect(screen.queryByText('Action notice 5')).not.toBeInTheDocument());
  });
});

describe('CSP', () => {
  type User = ReturnType<typeof userEvent.setup>;
  function ToastTrigger() {
    const { toast } = useToast();
    return <Button onClick={() => toast({ title: 'Saved' })}>Notify</Button>;
  }

  // Each case opens its popup the way a user does, then asserts no runtime <style> exists.
  const cases: ReadonlyArray<readonly [string, ReactNode, (user: User) => Promise<unknown>]> = [
    [
      'Dialog',
      <Dialog key="d" title="Open dialog" defaultOpen>
        Body
      </Dialog>,
      () => screen.findByRole('dialog'),
    ],
    [
      'AlertDialog',
      <AlertDialog
        key="a"
        defaultOpen
        title="Delete?"
        description="Gone for good."
        confirmLabel="Delete"
        cancelLabel="Keep"
        onConfirm={() => undefined}
      />,
      () => screen.findByRole('alertdialog'),
    ],
    [
      'Drawer',
      <Drawer key="r" title="Filters" defaultOpen>
        Body
      </Drawer>,
      () => screen.findByRole('dialog'),
    ],
    [
      'Select',
      <Select key="s" label="Fruit" options={fruits} />,
      async (user) => {
        await user.click(screen.getByRole('combobox', { name: 'Fruit' }));
        return screen.findByRole('listbox');
      },
    ],
    [
      'Combobox',
      <Combobox key="c" label="Fruit" options={fruits} />,
      async (user) => {
        await user.type(screen.getByRole('combobox', { name: 'Fruit' }), 'a');
        return screen.findByRole('listbox');
      },
    ],
    [
      'Menu',
      <Menu key="m" trigger="Actions" items={[{ id: 'a', label: 'Archive', onSelect: vi.fn() }]} />,
      async (user) => {
        await user.click(screen.getByRole('button', { name: 'Actions' }));
        return screen.findByRole('menu');
      },
    ],
    [
      'Popover',
      <Popover key="p" trigger="Details" defaultOpen>
        Body
      </Popover>,
      () => screen.findByRole('dialog'),
    ],
    [
      'Tooltip',
      <Tooltip key="t" content="Hint">
        <Button>Hinted</Button>
      </Tooltip>,
      async (user) => {
        await user.tab();
        return screen.findByText('Hint');
      },
    ],
    [
      'Tabs',
      <Tabs
        key="b"
        items={[
          { value: 'a', label: 'First', content: 'One' },
          { value: 'b', label: 'Second', content: 'Two' },
        ]}
      />,
      async (user) => {
        await user.click(screen.getByRole('tab', { name: 'Second' }));
        return screen.findByText('Two');
      },
    ],
    [
      'Toast',
      <ToastProvider key="o">
        <ToastTrigger />
      </ToastProvider>,
      async (user) => {
        await user.click(screen.getByRole('button', { name: 'Notify' }));
        return screen.findByText('Saved');
      },
    ],
  ];

  it.each(cases)(
    '%s never injects runtime <style> elements while open',
    async (_name, ui, open) => {
      const { user } = renderUi(ui);
      await open(user);
      expect(document.querySelectorAll('style')).toHaveLength(0);
    },
  );
});
