/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { createRef, StrictMode, useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import postcss, { type AtRule } from 'postcss';
import { describe, expect, it, vi } from 'vitest';
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Combobox,
  Field,
  IconButton,
  Input,
  Select,
  Switch,
  Table,
  Tabs,
  Textarea,
  ThemeProvider,
  ToggleGroup,
  usePortalContainer,
} from '../src/index';
import { renderUi } from './render';

describe('Button', () => {
  it('defaults to type="button" and fires onClick', async () => {
    const onClick = vi.fn();
    const { user } = renderUi(<Button onClick={onClick}>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('type', 'button');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('marks loading buttons busy, keeps them focusable, and blocks clicks', async () => {
    const onClick = vi.fn();
    const { user } = renderUi(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
    await user.tab();
    expect(button).toHaveFocus();
  });

  it('submits a form it sits outside of through the form attribute', async () => {
    const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
    const { user } = renderUi(
      <>
        <form id="profile" onSubmit={(event) => onSubmit(event.nativeEvent as SubmitEvent)} />
        <Button type="submit" form="profile">
          Save profile
        </Button>
      </>,
    );
    const button = screen.getByRole('button', { name: 'Save profile' });
    expect(button).toHaveAttribute('form', 'profile');
    await user.click(button);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('forwards disclosure and toggle state as ARIA attributes', () => {
    renderUi(
      <>
        <Button ariaExpanded={false} ariaControls="filters-panel">
          Filters
        </Button>
        <Button ariaPressed>Bold</Button>
      </>,
    );
    const disclosure = screen.getByRole('button', { name: 'Filters' });
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    expect(disclosure).toHaveAttribute('aria-controls', 'filters-panel');
    expect(screen.getByRole('button', { name: 'Bold', pressed: true })).toBeInTheDocument();
    expect(disclosure).not.toHaveAttribute('aria-pressed');
  });

  it('supports fullWidth and forwards refs across core interactive controls', () => {
    const buttonRef = createRef<HTMLButtonElement>();
    const iconRef = createRef<HTMLButtonElement>();
    const selectRef = createRef<HTMLButtonElement>();
    const checkboxRef = createRef<HTMLElement>();
    const switchRef = createRef<HTMLElement>();
    renderUi(
      <>
        <Button ref={buttonRef} fullWidth variant="primary">
          Continue
        </Button>
        <IconButton ref={iconRef} label="Close panel" icon={<svg aria-hidden="true" />} />
        <Select
          ref={selectRef}
          label="Region"
          options={[{ value: 'us', label: 'United States' }]}
        />
        <Checkbox ref={checkboxRef} label="Accept terms" />
        <Switch ref={switchRef} label="Reduced motion" />
      </>,
    );
    expect(buttonRef.current).toBe(screen.getByRole('button', { name: 'Continue' }));
    expect(buttonRef.current?.className).toContain('fullWidth');
    expect(iconRef.current).toBe(screen.getByRole('button', { name: 'Close panel' }));
    expect(selectRef.current).toBe(screen.getByRole('combobox', { name: 'Region' }));
    expect(checkboxRef.current).toBe(screen.getByRole('checkbox', { name: 'Accept terms' }));
    expect(switchRef.current).toBe(screen.getByRole('switch', { name: 'Reduced motion' }));
  });

  it('keeps loading buttons on their variant fill while disabled buttons turn grey', () => {
    // jsdom computes no styles, so match the rendered state attributes against the source rules
    // that paint the disabled fill (forced colors rules aside).
    const buttonCss = fs.readFileSync(
      path.resolve(import.meta.dirname, '../src/components/button/Button.module.css'),
      'utf8',
    );
    const disabledFill: string[] = [];
    postcss.parse(buttonCss).walkRules((rule) => {
      if (rule.parent?.type === 'atrule' && (rule.parent as AtRule).name === 'media') return;
      rule.walkDecls('background-color', (decl) => {
        if (decl.value.includes('--bound-disabled-bg')) disabledFill.push(...rule.selectors);
      });
    });
    expect(disabledFill.length).toBeGreaterThan(0);

    renderUi(
      <>
        <Button variant="primary" loading>
          Saving
        </Button>
        <Button variant="primary" disabled>
          Locked
        </Button>
      </>,
    );
    const paintsDisabled = (name: string) => {
      const probe = screen.getByRole('button', { name }).cloneNode(false) as HTMLElement;
      probe.className = 'button primary md';
      return disabledFill.some((selector) => probe.matches(selector));
    };
    expect(paintsDisabled('Saving')).toBe(false);
    expect(paintsDisabled('Locked')).toBe(true);
  });
});

describe('IconButton', () => {
  it('takes its accessible name from label and hides the glyph', () => {
    renderUi(<IconButton label="Delete row" icon={<svg data-testid="glyph" />} />);
    const button = screen.getByRole('button', { name: 'Delete row' });
    expect(within(button).getByTestId('glyph').parentElement).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it('supports loading, form submission, and toggle/disclosure ARIA parity with Button', async () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
    const { user } = renderUi(
      <>
        <IconButton
          label="Sync tokens"
          icon={<svg data-testid="sync-glyph" />}
          loading
          onClick={onClick}
        />
        <IconButton
          label="Pin sidebar"
          icon={<svg aria-hidden="true" />}
          ariaPressed
          ariaExpanded={false}
          ariaControls="sidebar-panel"
        />
        <form id="icon-form" onSubmit={(event) => onSubmit(event.nativeEvent as SubmitEvent)} />
        <IconButton
          label="Submit icon form"
          icon={<svg aria-hidden="true" />}
          type="submit"
          form="icon-form"
        />
      </>,
    );

    const loadingBtn = screen.getByRole('button', { name: 'Sync tokens' });
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');
    expect(within(loadingBtn).queryByTestId('sync-glyph')).not.toBeInTheDocument();
    await user.click(loadingBtn);
    expect(onClick).not.toHaveBeenCalled();

    const pinBtn = screen.getByRole('button', { name: 'Pin sidebar', pressed: true });
    expect(pinBtn).toHaveAttribute('aria-expanded', 'false');
    expect(pinBtn).toHaveAttribute('aria-controls', 'sidebar-panel');

    const submitBtn = screen.getByRole('button', { name: 'Submit icon form' });
    expect(submitBtn).toHaveAttribute('type', 'submit');
    expect(submitBtn).toHaveAttribute('form', 'icon-form');
    await user.click(submitBtn);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('Badge and Alert', () => {
  it('renders badge text inline', () => {
    renderUi(<Badge tone="success">Live</Badge>);
    expect(screen.getByText('Live').tagName).toBe('SPAN');
  });

  it.each([
    ['danger', 'alert', true],
    ['warning', 'alert', true],
    ['info', 'status', true],
    ['success', 'status', true],
    ['neutral', 'status', false],
  ] as const)('maps %s tone to role %s and built-in tone icon (%s)', (tone, role, hasIcon) => {
    renderUi(
      <Alert tone={tone} title="Heads up">
        Details
      </Alert>,
    );
    const region = screen.getByRole(role);
    expect(region).toHaveTextContent('Heads upDetails');
    const svgs = region.querySelectorAll('svg');
    expect(svgs).toHaveLength(hasIcon ? 1 : 0);
    if (hasIcon) {
      expect(svgs[0]).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('renders action slot and calls onDismiss from the dismiss button', async () => {
    const onAction = vi.fn();
    const onDismiss = vi.fn();
    const { user } = renderUi(
      <Alert
        tone="warning"
        title="Token drift detected"
        action={
          <Button size="sm" onClick={onAction}>
            Review
          </Button>
        }
        onDismiss={onDismiss}
      >
        3 files need updates.
      </Alert>,
    );

    await user.click(screen.getByRole('button', { name: 'Review' }));
    expect(onAction).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('Input and Textarea labels', () => {
  it('names a standalone Input through its own linked label', () => {
    renderUi(<Input label="Search" />);
    const input = screen.getByRole('textbox', { name: 'Search' });
    expect(screen.getByLabelText('Search')).toBe(input);
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toBeRequired();
  });

  it('keeps a visually hidden label in the accessibility tree', () => {
    renderUi(<Textarea label="Notes" labelHidden />);
    const textarea = screen.getByRole('textbox', { name: 'Notes' });
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(document.querySelectorAll('label')).toHaveLength(1);
  });

  it('forwards autofill, keyboard, length, and required hints to the native input', () => {
    renderUi(
      <Input
        label="Code"
        autoComplete="one-time-code"
        inputMode="numeric"
        maxLength={6}
        required
      />,
    );
    const input = screen.getByRole('textbox', { name: 'Code' });
    expect(input).toHaveAttribute('autocomplete', 'one-time-code');
    expect(input).toHaveAttribute('inputmode', 'numeric');
    expect(input).toHaveAttribute('maxlength', '6');
    expect(input).toBeRequired();
    // The visual marker is decorative; native required carries the state to assistive technology.
    expect(input).toHaveAccessibleName('Code');
  });

  it('exposes the native elements through ref and reports blur without an event', async () => {
    const inputRef = createRef<HTMLInputElement>();
    const textareaRef = createRef<HTMLTextAreaElement>();
    const onBlur = vi.fn();
    const { user } = renderUi(
      <>
        <Input label="Name" ref={inputRef} onBlur={onBlur} />
        <Textarea label="Bio" ref={textareaRef} />
      </>,
    );
    expect(inputRef.current).toBe(screen.getByRole('textbox', { name: 'Name' }));
    expect(textareaRef.current).toBe(screen.getByRole('textbox', { name: 'Bio' }));
    inputRef.current?.focus();
    await user.tab();
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledWith();
  });

  it('reports Input and Textarea edits through onValueChange', async () => {
    const onInput = vi.fn();
    const onText = vi.fn();
    const { user } = renderUi(
      <>
        <Input label="Name" onValueChange={onInput} />
        <Field>
          <Textarea label="Notes" rows={3} onValueChange={onText} />
        </Field>
      </>,
    );
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Ada');
    expect(onInput).toHaveBeenLastCalledWith('Ada', expect.anything());

    const textarea = screen.getByRole('textbox', { name: 'Notes' });
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea).toHaveAttribute('rows', '3');
    await user.type(textarea, 'Hi');
    expect(onText).toHaveBeenLastCalledWith('Hi', expect.anything());
  });

  it('supports Input prefix/suffix affixes, date/time types, and Textarea showCount', async () => {
    const { user } = renderUi(
      <>
        <Input label="Monthly cap" prefix="$" suffix="USD" defaultValue="250" />
        <Input label="Launch date" type="date" defaultValue="2026-12-15" />
        <Input label="Window start" type="time" defaultValue="09:00" />
        <Textarea label="Summary" maxLength={50} showCount defaultValue="Hello" />
        <Textarea label="No limit" showCount defaultValue="Untracked" />
      </>,
    );

    const cap = screen.getByRole('textbox', { name: 'Monthly cap' });
    expect(cap).toHaveValue('250');
    expect(screen.getByText('$')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('USD')).toHaveAttribute('aria-hidden', 'true');

    expect(screen.getByLabelText('Launch date')).toHaveAttribute('type', 'date');
    expect(screen.getByLabelText('Window start')).toHaveAttribute('type', 'time');

    expect(screen.getByText('5 / 50')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Summary' }), '!');
    expect(screen.getByText('6 / 50')).toBeInTheDocument();
    expect(screen.queryByText(/9 \//)).not.toBeInTheDocument();
  });
});

describe('Field around a labeled control', () => {
  it('links description and error to the Input and keeps one label', () => {
    renderUi(
      <Field description="Help" error="Bad value" required>
        <Input label="Work email" type="email" autoComplete="email" />
      </Field>,
    );
    expect(document.querySelectorAll('label')).toHaveLength(1);
    const input = screen.getByRole('textbox', { name: 'Work email' });
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('autocomplete', 'email');
    expect(input).toHaveAccessibleDescription(/Help/);
    expect(input).toHaveAccessibleDescription(/Bad value/);
  });

  it('leaves a valid Field control unmarked', () => {
    renderUi(
      <Field description="Shown on invoices">
        <Textarea label="Billing address" />
      </Field>,
    );
    const textarea = screen.getByRole('textbox', { name: 'Billing address' });
    expect(textarea).not.toHaveAttribute('aria-invalid');
    expect(textarea).not.toBeRequired();
    expect(textarea).toHaveAccessibleDescription('Shown on invoices');
  });

  it('wraps a Select without adding a second label and passes required through', () => {
    renderUi(
      <Field description="Choose one" error="Pick a region" required>
        <Select
          label="Region"
          options={[
            { value: 'us', label: 'United States' },
            { value: 'eu', label: 'European Union' },
          ]}
        />
      </Field>,
    );
    // Base UI renders the Select label as a div, so count rendered label text rather than tags.
    expect(screen.getAllByText('Region')).toHaveLength(1);
    const trigger = screen.getByRole('combobox', { name: 'Region' });
    expect(trigger).toBeRequired();
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
    expect(trigger).toHaveAccessibleDescription(/Choose one/);
    expect(trigger).toHaveAccessibleDescription(/Pick a region/);
    expect(screen.getByText('*')).toHaveAttribute('aria-hidden', 'true');
  });

  it('wraps a Combobox without adding a second label and passes required through', () => {
    renderUi(
      <Field description="Where you pay taxes" error="Choose a country" required>
        <Combobox label="Country" options={[{ value: 'ca', label: 'Canada' }]} />
      </Field>,
    );
    expect(document.querySelectorAll('label')).toHaveLength(1);
    const input = screen.getByRole('combobox', { name: 'Country' });
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/Where you pay taxes/);
    expect(input).toHaveAccessibleDescription(/Choose a country/);
    expect(screen.getByText('*')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Checkbox and Switch', () => {
  it('toggles a checkbox by clicking its visible label', async () => {
    const onCheckedChange = vi.fn();
    const { user } = renderUi(<Checkbox label="Accept terms" onCheckedChange={onCheckedChange} />);
    await user.click(screen.getByText('Accept terms'));
    expect(onCheckedChange).toHaveBeenCalledWith(true, expect.anything());
    expect(screen.getByRole('checkbox', { name: 'Accept terms' })).toBeChecked();
  });

  it('toggles a switch by keyboard', async () => {
    const onCheckedChange = vi.fn();
    const { user } = renderUi(<Switch label="Notifications" onCheckedChange={onCheckedChange} />);
    const control = screen.getByRole('switch', { name: 'Notifications' });
    control.focus();
    await user.keyboard(' ');
    expect(onCheckedChange).toHaveBeenCalledWith(true, expect.anything());
  });

  it('links description via aria-describedby and supports layout="row" on Checkbox and Switch', async () => {
    const onCheckboxChange = vi.fn();
    const onSwitchChange = vi.fn();
    const { user } = renderUi(
      <>
        <Checkbox
          label="Email digest"
          description="Sent once per week on Monday."
          layout="row"
          onCheckedChange={onCheckboxChange}
        />
        <Switch
          label="Auto-deploy"
          description="Deploy automatically when checks pass."
          layout="row"
          onCheckedChange={onSwitchChange}
        />
      </>,
    );

    const checkbox = screen.getByRole('checkbox', { name: 'Email digest' });
    expect(checkbox).toHaveAccessibleDescription('Sent once per week on Monday.');
    await user.click(screen.getByText('Email digest'));
    expect(onCheckboxChange).toHaveBeenCalledWith(true, expect.anything());

    const toggle = screen.getByRole('switch', { name: 'Auto-deploy' });
    expect(toggle).toHaveAccessibleDescription('Deploy automatically when checks pass.');
    await user.click(screen.getByText('Auto-deploy'));
    expect(onSwitchChange).toHaveBeenCalledWith(true, expect.anything());
  });
});

describe('ToggleGroup', () => {
  function Density({ initial = 'comfortable' }: { initial?: string | null }) {
    const [value, setValue] = useState<string | null>(initial);
    return (
      <ToggleGroup
        label="Density"
        value={value}
        onValueChange={setValue}
        options={[
          { value: 'comfortable', label: 'Comfortable' },
          { value: 'compact', label: 'Compact' },
        ]}
      />
    );
  }

  it('keeps exactly one pressed option', async () => {
    const { user } = renderUi(<Density />);
    const group = screen.getByRole('group', { name: 'Density' });
    const compact = within(group).getByRole('button', { name: 'Compact' });
    await user.click(compact);
    expect(compact).toHaveAttribute('aria-pressed', 'true');
    await user.click(compact);
    expect(compact).toHaveAttribute('aria-pressed', 'true');
    expect(within(group).getByRole('button', { name: 'Comfortable' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('renders nothing pressed for a null value until the user picks an option', async () => {
    const { user } = renderUi(<Density initial={null} />);
    const group = screen.getByRole('group', { name: 'Density' });
    const buttons = within(group).getAllByRole('button');
    for (const button of buttons) expect(button).toHaveAttribute('aria-pressed', 'false');

    const compact = within(group).getByRole('button', { name: 'Compact' });
    await user.click(compact);
    expect(compact).toHaveAttribute('aria-pressed', 'true');
    await user.click(compact);
    expect(compact).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('Tabs', () => {
  const items = [
    { value: 'tokens', label: 'Tokens', content: 'Token panel' },
    { value: 'usage', label: 'Usage', content: 'Usage panel' },
    { value: 'api', label: 'API', content: 'API panel', disabled: true },
  ];

  it('selects the first enabled tab and moves with roving tabindex', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(<Tabs items={items} onValueChange={onValueChange} />);
    const tokens = screen.getByRole('tab', { name: 'Tokens' });
    expect(tokens).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Token panel');

    tokens.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Usage' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onValueChange).toHaveBeenLastCalledWith('usage');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Usage panel');
  });

  it('keeps inactive panels mounted and hidden when keepMounted is enabled', async () => {
    const { user, rerender } = renderUi(<Tabs items={items} />);
    expect(screen.queryByText('Usage panel')).not.toBeInTheDocument();

    rerender(<Tabs items={items} keepMounted />);
    const tokenPanel = screen.getByText('Token panel');
    const usagePanel = screen.getByText('Usage panel');
    expect(tokenPanel).toBeVisible();
    expect(tokenPanel).not.toHaveAttribute('hidden');
    expect(usagePanel).toBeInTheDocument();
    expect(usagePanel).toHaveAttribute('hidden');
    expect(usagePanel).not.toBeVisible();

    await user.click(screen.getByRole('tab', { name: 'Usage' }));
    expect(usagePanel).toBeVisible();
    expect(usagePanel).not.toHaveAttribute('hidden');
    expect(tokenPanel).toBeInTheDocument();
    expect(tokenPanel).toHaveAttribute('hidden');
    expect(tokenPanel).not.toBeVisible();
  });

  it('renders numeric (including 0) and string badges inside tab triggers', () => {
    renderUi(
      <Tabs
        items={[
          { value: 'issues', label: 'Issues', badge: 0, content: 'No issues' },
          { value: 'diff', label: 'Diff', badge: 'New', content: 'Diff view' },
        ]}
      />,
    );

    expect(screen.getByRole('tab', { name: /Issues/ })).toHaveTextContent('0');
    expect(screen.getByRole('tab', { name: /Diff/ })).toHaveTextContent('New');
  });
});

describe('Table', () => {
  it('renders a semantic table named by its caption', () => {
    renderUi(
      <Table caption="Tokens" stickyHeader>
        <thead>
          <tr>
            <th scope="col">Name</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>--bound-space-1</td>
          </tr>
        </tbody>
      </Table>,
    );
    const table = screen.getByRole('table', { name: 'Tokens' });
    expect(within(table).getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
  });

  const rows = (
    <tbody>
      <tr>
        <td>--bound-space-1</td>
      </tr>
    </tbody>
  );

  it('makes a captioned scroll box a focusable region named by the caption', () => {
    renderUi(<Table caption="Tokens">{rows}</Table>);
    const region = screen.getByRole('region', { name: 'Tokens' });
    expect(region).toHaveAttribute('tabIndex', '0');
    expect(region).toContainElement(screen.getByRole('table'));
  });

  it('names a captionless focusable scroll box so the focus stop is never anonymous', () => {
    renderUi(<Table>{rows}</Table>);
    const group = screen.getByRole('group', { name: 'Table' });
    expect(group).toHaveAttribute('aria-label', 'Table');
    expect(group).toHaveAttribute('tabIndex', '0');
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});

describe('ThemeProvider', () => {
  function PortalProbe() {
    const container = usePortalContainer();
    return <output>{container ? container.getAttribute('data-theme') : 'body'}</output>;
  }

  it('renders one sibling portal host per themed provider and removes it on unmount', () => {
    const { container, unmount } = render(
      <StrictMode>
        <ThemeProvider>
          <PortalProbe />
          <ThemeProvider theme="light">
            <PortalProbe />
            <ThemeProvider theme="dark" density="compact" scoped>
              <PortalProbe />
            </ThemeProvider>
          </ThemeProvider>
        </ThemeProvider>
      </StrictMode>,
    );

    // The attribute-free provider adds no host; the unscoped and scoped themed providers each add one.
    const hosts = [...document.querySelectorAll('[data-bound-portal-host]')];
    expect(hosts.map((host) => host.getAttribute('data-theme')).sort()).toEqual(['dark', 'light']);
    const scopedHost = document.querySelector('[data-bound-portal-host][data-theme="dark"]');
    expect(scopedHost).toHaveAttribute('data-density', 'compact');
    // The host is a sibling of the scope box, so the scope's overflow never clips popups.
    const scope = scopedHost?.previousElementSibling;
    expect(scope).toHaveAttribute('data-theme', 'dark');
    expect(scope?.contains(scopedHost ?? null)).toBe(false);

    const probes = screen.getAllByRole('status');
    expect(probes.map((probe) => probe.textContent)).toEqual(['body', 'light', 'dark']);

    unmount();
    expect(document.querySelectorAll('[data-bound-portal-host]')).toHaveLength(0);
    expect(container).toBeEmptyDOMElement();
  });
});
