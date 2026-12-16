import { useState } from 'react';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Accordion, type AccordionItem } from '../src/components/accordion/Accordion';
import { Collapsible } from '../src/components/collapsible/Collapsible';
import { Progress } from '../src/components/progress/Progress';
import { Slider } from '../src/components/slider/Slider';
import { renderUi } from './render';

describe('Slider', () => {
  it('exposes role="slider" with accessible name and increments via keyboard', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <Slider
        label="Volume"
        defaultValue={20}
        min={10}
        max={50}
        step={5}
        onValueChange={onValueChange}
      />,
    );

    const slider = screen.getByRole('slider', { name: 'Volume' });
    expect(slider).toHaveAttribute('aria-labelledby');
    expect(slider).toHaveAttribute('aria-valuenow', '20');
    expect(screen.getByText('20')).toBeInTheDocument();

    slider.focus();
    await user.keyboard('{ArrowRight}');
    expect(slider).toHaveAttribute('aria-valuenow', '25');
    expect(onValueChange).toHaveBeenLastCalledWith(25);

    await user.keyboard('{End}');
    expect(slider).toHaveAttribute('aria-valuenow', '50');
    expect(onValueChange).toHaveBeenLastCalledWith(50);

    await user.keyboard('{Home}');
    expect(slider).toHaveAttribute('aria-valuenow', '10');
    expect(onValueChange).toHaveBeenLastCalledWith(10);
  });

  it('supports hidden labels, custom formatValue, and disabled state', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <>
        <Slider label="Zoom" labelHidden defaultValue={75} formatValue={(value) => `${value}%`} />
        <Slider
          label="Locked level"
          defaultValue={40}
          disabled
          showValue={false}
          onValueChange={onValueChange}
        />
      </>,
    );

    const zoom = screen.getByRole('slider', { name: 'Zoom' });
    expect(zoom).toHaveAttribute('aria-valuetext', '75%');
    expect(screen.getByText('75%')).toBeInTheDocument();

    const locked = screen.getByRole('slider', { name: 'Locked level' });
    expect(locked).toBeDisabled();
    expect(screen.queryByText('40')).not.toBeInTheDocument();
    locked.focus();
    await user.keyboard('{ArrowRight}');
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe('Accordion', () => {
  const items: readonly AccordionItem[] = [
    { value: 'tokens', title: 'Tokens', content: 'Protected token details' },
    { value: 'lint', title: 'Linting', content: 'ESLint and Stylelint rules' },
    { value: 'locked', title: 'Locked', content: 'Hidden locked details', disabled: true },
  ];

  it('collapses the previous item in single-open mode and blocks disabled items', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(<Accordion items={items} onValueChange={onValueChange} />);

    const tokensTrigger = screen.getByRole('button', { name: 'Tokens' });
    const lintTrigger = screen.getByRole('button', { name: 'Linting' });
    const lockedTrigger = screen.getByRole('button', { name: 'Locked' });

    await user.click(tokensTrigger);
    expect(tokensTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Protected token details')).toBeVisible();
    expect(onValueChange).toHaveBeenLastCalledWith(['tokens']);

    await user.click(lintTrigger);
    expect(lintTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(tokensTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Protected token details')).not.toBeInTheDocument();
    expect(screen.getByText('ESLint and Stylelint rules')).toBeVisible();
    expect(onValueChange).toHaveBeenLastCalledWith(['lint']);

    expect(lockedTrigger).toBeDisabled();
    await user.click(lockedTrigger);
    expect(lockedTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Hidden locked details')).not.toBeInTheDocument();
  });

  it('allows multiple open items when multiple is enabled', async () => {
    const { user } = renderUi(<Accordion items={items} multiple />);

    await user.click(screen.getByRole('button', { name: 'Tokens' }));
    await user.click(screen.getByRole('button', { name: 'Linting' }));

    expect(screen.getByRole('button', { name: 'Tokens' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Linting' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByText('Protected token details')).toBeVisible();
    expect(screen.getByText('ESLint and Stylelint rules')).toBeVisible();
  });

  it.each([2, 3, 4] as const)('renders h%d headings for headingLevel=%d', (level) => {
    renderUi(<Accordion items={items.slice(0, 2)} headingLevel={level} />);
    const headings = screen.getAllByRole('heading', { level });
    expect(headings).toHaveLength(2);
    expect(headings[0]?.tagName).toBe(`H${level}`);
  });

  it('renders optional summary and typed status badge on collapsed rows and still expands', async () => {
    const { user } = renderUi(
      <Accordion
        items={[
          {
            value: 'contrast',
            title: 'Contrast proof',
            summary: '316 pairs across 4 themes',
            badge: { label: 'Passing', tone: 'success' },
            content: 'Every pair meets WCAG AA or AAA.',
          },
        ]}
      />,
    );

    const trigger = screen.getByRole('button', { name: /Contrast proof/ });
    expect(trigger).toHaveTextContent('316 pairs across 4 themes');
    expect(trigger).toHaveTextContent('Passing');
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Every pair meets WCAG AA or AAA.')).toBeVisible();
  });
});

describe('Collapsible', () => {
  it('starts closed by default and toggles panel visibility and aria-expanded on click', async () => {
    const { user } = renderUi(
      <Collapsible trigger="Show build details">All checks passed.</Collapsible>,
    );

    const trigger = screen.getByRole('button', { name: 'Show build details' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('All checks passed.')).not.toBeInTheDocument();

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('All checks passed.')).toBeVisible();

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('All checks passed.')).not.toBeInTheDocument();
  });

  it('supports controlled open and onOpenChange', async () => {
    const onOpenChange = vi.fn();

    function Controlled() {
      const [open, setOpen] = useState(false);
      return (
        <Collapsible
          trigger="Advanced options"
          open={open}
          onOpenChange={(next) => {
            onOpenChange(next);
            setOpen(next);
          }}
        >
          Strict token validation
        </Collapsible>
      );
    }

    const { user } = renderUi(<Controlled />);
    const trigger = screen.getByRole('button', { name: 'Advanced options' });

    await user.click(trigger);
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Strict token validation')).toBeVisible();

    await user.click(trigger);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('prevents toggling when disabled', async () => {
    const onOpenChange = vi.fn();
    const { user } = renderUi(
      <Collapsible trigger="Locked panel" disabled onOpenChange={onOpenChange}>
        Secret content
      </Collapsible>,
    );

    const trigger = screen.getByRole('button', { name: 'Locked panel' });
    expect(trigger).toBeDisabled();
    await user.click(trigger);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Secret content')).not.toBeInTheDocument();
  });

  it('keeps closed panel text in the DOM while hidden when keepMounted is enabled', async () => {
    const { user } = renderUi(
      <Collapsible trigger="Show build details" keepMounted>
        Mounted disclosure details
      </Collapsible>,
    );

    const trigger = screen.getByRole('button', { name: 'Show build details' });
    const content = screen.getByText('Mounted disclosure details');
    const panel = content.closest('[hidden]');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(content).toBeInTheDocument();
    expect(panel).not.toBeNull();
    expect(panel).toHaveAttribute('hidden');
    expect(content).not.toBeVisible();

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(panel).not.toHaveAttribute('hidden');
    expect(content).toBeVisible();

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(content).toBeInTheDocument();
    expect(panel).toHaveAttribute('hidden');
    expect(content).not.toBeVisible();
  });
});

describe('Progress', () => {
  it('exposes role="progressbar" with aria-valuenow and accessible name when determinate', () => {
    renderUi(<Progress label="Uploading manifest" value={65} />);

    const bar = screen.getByRole('progressbar', { name: 'Uploading manifest' });
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(bar).toHaveAttribute('aria-valuenow', '65');
    expect(screen.getByText('65%')).toBeInTheDocument();
  });

  it('omits aria-valuenow when indeterminate (value={null})', () => {
    renderUi(<Progress label="Building packages" labelHidden value={null} />);

    const bar = screen.getByRole('progressbar', { name: 'Building packages' });
    expect(bar).not.toHaveAttribute('aria-valuenow');
    expect(bar).toHaveAttribute('data-indeterminate');
  });

  it.each(['default', 'success', 'warning', 'danger'] as const)(
    'applies the %s tone cleanly',
    (tone) => {
      renderUi(<Progress label={`Status ${tone}`} value={80} tone={tone} showValue={false} />);

      const bar = screen.getByRole('progressbar', { name: `Status ${tone}` });
      expect(bar).toHaveAttribute('data-tone', tone);
      expect(bar).toHaveAttribute('aria-valuenow', '80');
      expect(screen.queryByText('80%')).not.toBeInTheDocument();
    },
  );
});
