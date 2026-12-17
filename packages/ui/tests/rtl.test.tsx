/// <reference types="@testing-library/jest-dom/vitest" />
import { StrictMode, useState } from 'react';
import { DirectionProvider, useDirection } from '@base-ui/react/direction-provider';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type {
  ColorScheme,
  ContrastMode,
  DensityMode,
  Direction,
  DrawerSide,
  MotionMode,
} from '@boundui/contracts/literals';
import {
  Dialog,
  Drawer,
  Link,
  TagGroup,
  ThemeProvider,
  ToastProvider,
  useToast,
  type BoundLinkRenderProps,
} from '../src/index';
import { DatePicker, DateRangePicker } from '../src/date-picker';

afterEach(cleanup);

function CustomRouterLink({ href, children, ...rest }: BoundLinkRenderProps) {
  return (
    <a href={href} data-router-link="custom" {...rest}>
      {children}
    </a>
  );
}

function StatefulProbe() {
  const [count, setCount] = useState(0);
  const direction = useDirection();
  return (
    <div>
      <button type="button" onClick={() => setCount((c) => c + 1)}>
        Count: {count}
      </button>
      <output data-testid="dir">{direction}</output>
      <Link href="/tokens">Tokens</Link>
    </div>
  );
}

describe('ThemeProvider direction and stability', () => {
  it('preserves child state and updates portal host attributes across theme, contrast, density, motion, and dir combinations', async () => {
    const combinations: ReadonlyArray<{
      readonly theme?: ColorScheme | undefined;
      readonly contrast?: ContrastMode | undefined;
      readonly density?: DensityMode | undefined;
      readonly motion?: MotionMode | undefined;
      readonly dir?: Direction | undefined;
      readonly linkComponent?: typeof CustomRouterLink | undefined;
    }> = [
      {},
      { dir: 'rtl' },
      { contrast: 'high' },
      { density: 'compact' },
      { motion: 'reduced' },
      { motion: 'none' },
      { density: 'compact', dir: 'rtl' },
      { theme: 'dark', linkComponent: CustomRouterLink },
      { theme: 'dark', contrast: 'high', linkComponent: CustomRouterLink },
      { theme: 'dark', dir: 'rtl', linkComponent: CustomRouterLink },
      { theme: 'dark', density: 'compact' },
      {
        theme: 'dark',
        contrast: 'high',
        density: 'compact',
        motion: 'full',
        dir: 'rtl',
        linkComponent: CustomRouterLink,
      },
      {},
    ];

    const user = userEvent.setup();
    const { rerender } = render(
      <StrictMode>
        <ThemeProvider>
          <StatefulProbe />
        </ThemeProvider>
      </StrictMode>,
    );

    let expectedCount = 0;
    for (const props of combinations) {
      rerender(
        <StrictMode>
          <ThemeProvider {...props}>
            <StatefulProbe />
          </ThemeProvider>
        </StrictMode>,
      );

      // Child state must survive every transition with zero remounts.
      const button = screen.getByRole('button', { name: `Count: ${expectedCount}` });
      await user.click(button);
      expectedCount += 1;
      expect(screen.getByRole('button', { name: `Count: ${expectedCount}` })).toBeInTheDocument();

      const expectedDir = props.dir ?? 'ltr';
      expect(screen.getByTestId('dir')).toHaveTextContent(expectedDir);

      const link = screen.getByRole('link', { name: 'Tokens' });
      if (props.linkComponent) {
        expect(link).toHaveAttribute('data-router-link', 'custom');
      } else {
        expect(link).not.toHaveAttribute('data-router-link');
      }

      const needsHost =
        props.theme !== undefined ||
        props.contrast !== undefined ||
        props.density !== undefined ||
        props.motion !== undefined ||
        props.dir !== undefined;
      const host = document.querySelector('[data-bound-portal-host]');
      if (needsHost) {
        expect(host).not.toBeNull();
        if (props.theme !== undefined) expect(host).toHaveAttribute('data-theme', props.theme);
        else expect(host).not.toHaveAttribute('data-theme');
        if (props.contrast !== undefined)
          expect(host).toHaveAttribute('data-contrast', props.contrast);
        else expect(host).not.toHaveAttribute('data-contrast');
        if (props.density !== undefined)
          expect(host).toHaveAttribute('data-density', props.density);
        else expect(host).not.toHaveAttribute('data-density');
        if (props.motion !== undefined) expect(host).toHaveAttribute('data-motion', props.motion);
        else expect(host).not.toHaveAttribute('data-motion');
        if (props.dir !== undefined) expect(host).toHaveAttribute('dir', props.dir);
        else expect(host).not.toHaveAttribute('dir');
      } else {
        expect(host).toBeNull();
      }
    }
  });

  it('portals popups into a dir-carrying sibling host when dir is set without theme or density', async () => {
    render(
      <StrictMode>
        <ThemeProvider dir="rtl">
          <Dialog title="RTL dialog" defaultOpen>
            Body
          </Dialog>
        </ThemeProvider>
      </StrictMode>,
    );

    const dialog = await screen.findByRole('dialog', { name: 'RTL dialog' });
    const host = document.querySelector('[data-bound-portal-host]');
    expect(host).toHaveAttribute('dir', 'rtl');
    expect(host).not.toHaveAttribute('data-theme');
    expect(host).not.toHaveAttribute('data-density');
    expect(host?.contains(dialog)).toBe(true);
    expect(dialog.closest('[dir]')).toHaveAttribute('dir', 'rtl');
  });

  it('inherits ancestor direction in nested providers and allows an explicit override', async () => {
    function DirectionReadout({ id }: { id: string }) {
      return <output data-testid={id}>{useDirection()}</output>;
    }

    render(
      <StrictMode>
        <ThemeProvider dir="rtl">
          <ThemeProvider theme="dark">
            <DirectionReadout id="inherited" />
            <Dialog title="Inherited RTL" defaultOpen>
              Body
            </Dialog>
          </ThemeProvider>
          <ThemeProvider dir="ltr">
            <DirectionReadout id="overridden" />
          </ThemeProvider>
        </ThemeProvider>
      </StrictMode>,
    );

    expect(screen.getByTestId('inherited')).toHaveTextContent('rtl');
    expect(screen.getByTestId('overridden')).toHaveTextContent('ltr');

    const dialog = await screen.findByRole('dialog', { name: 'Inherited RTL' });
    expect(dialog.closest('[data-theme]')).toHaveAttribute('data-theme', 'dark');
    expect(dialog.closest('[dir]')).toHaveAttribute('dir', 'rtl');
  });
});

describe('Drawer directional placement', () => {
  const cases: ReadonlyArray<readonly [Direction, DrawerSide, 'left' | 'right']> = [
    ['ltr', 'right', 'right'],
    ['ltr', 'left', 'left'],
    ['ltr', 'start', 'left'],
    ['ltr', 'end', 'right'],
    ['rtl', 'right', 'right'],
    ['rtl', 'left', 'left'],
    ['rtl', 'start', 'right'],
    ['rtl', 'end', 'left'],
  ];

  it.each(cases)(
    'resolves dir="%s" with side="%s" to physical data-side="%s" on viewport and popup',
    async (dir, side, expectedSide) => {
      render(
        <StrictMode>
          <ThemeProvider dir={dir}>
            <Drawer title={`Drawer ${dir} ${side}`} side={side} defaultOpen>
              Panel content
            </Drawer>
          </ThemeProvider>
        </StrictMode>,
      );

      const popup = await screen.findByRole('dialog', { name: `Drawer ${dir} ${side}` });
      const viewport = popup.parentElement;

      expect(popup).toHaveAttribute('data-side', expectedSide);
      expect(viewport).toHaveAttribute('data-side', expectedSide);
      expect(popup.closest('[dir]')).toHaveAttribute('dir', dir);
    },
  );

  it('defaults side to logical end (right in LTR, left in RTL)', async () => {
    render(
      <StrictMode>
        <ThemeProvider dir="ltr">
          <Drawer title="Default LTR drawer" defaultOpen>
            Panel content
          </Drawer>
        </ThemeProvider>
      </StrictMode>,
    );
    const ltrPopup = await screen.findByRole('dialog', { name: 'Default LTR drawer' });
    expect(ltrPopup).toHaveAttribute('data-side', 'right');
    expect(ltrPopup.parentElement).toHaveAttribute('data-side', 'right');

    cleanup();
    render(
      <StrictMode>
        <ThemeProvider dir="rtl">
          <Drawer title="Default RTL drawer" defaultOpen>
            Panel content
          </Drawer>
        </ThemeProvider>
      </StrictMode>,
    );
    const rtlPopup = await screen.findByRole('dialog', { name: 'Default RTL drawer' });
    expect(rtlPopup).toHaveAttribute('data-side', 'left');
    expect(rtlPopup.parentElement).toHaveAttribute('data-side', 'left');
  });

  it('follows <html dir="rtl"> automatically when ThemeProvider omits dir', async () => {
    const previousDir = document.documentElement.dir;
    document.documentElement.dir = 'rtl';
    try {
      render(
        <StrictMode>
          <ThemeProvider>
            <Drawer title="Document RTL start" side="start" defaultOpen>
              Panel content
            </Drawer>
          </ThemeProvider>
        </StrictMode>,
      );
      const popup = await screen.findByRole('dialog', { name: 'Document RTL start' });
      expect(popup).toHaveAttribute('data-side', 'right');
      expect(popup.parentElement).toHaveAttribute('data-side', 'right');
    } finally {
      document.documentElement.dir = previousDir;
    }
  });

  it('resolves <Drawer side="start"> under <html dir="rtl"> with no ThemeProvider', async () => {
    const previousDir = document.documentElement.dir;
    document.documentElement.dir = 'rtl';
    try {
      render(
        <StrictMode>
          <Drawer title="No-provider RTL start" side="start" defaultOpen>
            Panel content
          </Drawer>
        </StrictMode>,
      );
      const popup = await screen.findByRole('dialog', { name: 'No-provider RTL start' });
      expect(popup).toHaveAttribute('data-side', 'right');
      expect(popup.parentElement).toHaveAttribute('data-side', 'right');
    } finally {
      document.documentElement.dir = previousDir;
    }
  });

  it('preserves an external Base UI DirectionProvider direction="rtl" across ThemeProvider without dir', async () => {
    function DirectionReadout() {
      return <output data-testid="external-dir">{useDirection()}</output>;
    }

    render(
      <StrictMode>
        <DirectionProvider direction="rtl">
          <ThemeProvider theme="dark">
            <DirectionReadout />
            <Drawer title="External provider RTL" side="start" defaultOpen>
              Panel content
            </Drawer>
          </ThemeProvider>
        </DirectionProvider>
      </StrictMode>,
    );

    expect(screen.getByTestId('external-dir')).toHaveTextContent('rtl');
    const popup = await screen.findByRole('dialog', { name: 'External provider RTL' });
    expect(popup).toHaveAttribute('data-side', 'right');
    expect(popup.parentElement).toHaveAttribute('data-side', 'right');
  });

  it('resolves <html dir="auto"> via computed document direction', async () => {
    const previousDir = document.documentElement.dir;
    const previousStyleDir = document.documentElement.style.direction;
    document.documentElement.dir = 'auto';
    document.documentElement.style.direction = 'rtl';
    try {
      render(
        <StrictMode>
          <ThemeProvider>
            <Drawer title="Auto RTL start" side="start" defaultOpen>
              Panel content
            </Drawer>
          </ThemeProvider>
        </StrictMode>,
      );
      const rtlPopup = await screen.findByRole('dialog', { name: 'Auto RTL start' });
      expect(rtlPopup).toHaveAttribute('data-side', 'right');

      cleanup();
      document.documentElement.style.direction = 'ltr';
      render(
        <StrictMode>
          <Drawer title="Auto LTR start" side="start" defaultOpen>
            Panel content
          </Drawer>
        </StrictMode>,
      );
      const ltrPopup = await screen.findByRole('dialog', { name: 'Auto LTR start' });
      expect(ltrPopup).toHaveAttribute('data-side', 'left');
    } finally {
      document.documentElement.dir = previousDir;
      document.documentElement.style.direction = previousStyleDir;
    }
  });
});

function ToastTrigger({ title }: { title: string }) {
  const { toast } = useToast();
  return (
    <button type="button" onClick={() => toast({ title })}>
      Show toast
    </button>
  );
}

describe('Toast RTL swipe direction', () => {
  it('enables left horizontal swipe in RTL without ThemeProvider and right swipe in LTR', async () => {
    const user = userEvent.setup();
    const previousDir = document.documentElement.dir;
    document.documentElement.dir = 'rtl';
    try {
      render(
        <StrictMode>
          <ToastProvider>
            <ToastTrigger title="RTL notification" />
          </ToastProvider>
        </StrictMode>,
      );

      await user.click(screen.getByRole('button', { name: 'Show toast' }));
      const rtlToast = await screen.findByRole('dialog', { name: 'RTL notification' });

      // Swiping right is not an active RTL horizontal swipe direction.
      fireEvent.pointerDown(rtlToast, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerMove(rtlToast, { pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerMove(rtlToast, { pointerId: 1, clientX: 160, clientY: 100 });
      expect(rtlToast).not.toHaveAttribute('data-swipe-direction', 'right');
      fireEvent.pointerCancel(rtlToast, { pointerId: 1 });

      // Swiping left matches the RTL inline-end edge and activates data-swipe-direction="left".
      fireEvent.pointerDown(rtlToast, { button: 0, pointerId: 1, clientX: 160, clientY: 100 });
      fireEvent.pointerMove(rtlToast, { pointerId: 1, clientX: 160, clientY: 100 });
      fireEvent.pointerMove(rtlToast, { pointerId: 1, clientX: 100, clientY: 100 });
      expect(rtlToast).toHaveAttribute('data-swipe-direction', 'left');
      fireEvent.pointerCancel(rtlToast, { pointerId: 1 });
    } finally {
      document.documentElement.dir = previousDir;
    }

    cleanup();
    render(
      <StrictMode>
        <ThemeProvider dir="ltr">
          <ToastProvider>
            <ToastTrigger title="LTR notification" />
          </ToastProvider>
        </ThemeProvider>
      </StrictMode>,
    );

    await user.click(screen.getByRole('button', { name: 'Show toast' }));
    const ltrToast = await screen.findByRole('dialog', { name: 'LTR notification' });
    fireEvent.pointerDown(ltrToast, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(ltrToast, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(ltrToast, { pointerId: 1, clientX: 160, clientY: 100 });
    expect(ltrToast).toHaveAttribute('data-swipe-direction', 'right');
    fireEvent.pointerCancel(ltrToast, { pointerId: 1 });
  });
});

describe('TagGroup and calendar picker RTL navigation', () => {
  it('reverses TagGroup horizontal arrow navigation under ThemeProvider dir="rtl"', async () => {
    const user = userEvent.setup();
    render(
      <StrictMode>
        <ThemeProvider dir="rtl">
          <TagGroup
            label="RTL filters"
            items={[
              { value: 'first', label: 'First' },
              { value: 'second', label: 'Second' },
            ]}
            onRemove={() => {}}
          />
        </ThemeProvider>
      </StrictMode>,
    );

    const first = screen.getByRole('button', { name: 'Remove First' });
    const second = screen.getByRole('button', { name: 'Remove Second' });
    first.focus();
    // In RTL, ArrowLeft advances to the next tag and ArrowRight returns to the previous tag.
    await user.keyboard('{ArrowLeft}');
    expect(second).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(first).toHaveFocus();
  });

  it('reverses DatePicker and DateRangePicker day arrows inside the RTL portal host', async () => {
    const user = userEvent.setup();
    render(
      <StrictMode>
        <ThemeProvider dir="rtl">
          <DatePicker label="RTL single" defaultValue="2026-06-15" />
          <DateRangePicker
            label="RTL range"
            defaultValue={{ start: '2026-06-15', end: '2026-06-18' }}
          />
        </ThemeProvider>
      </StrictMode>,
    );

    const singleTrigger = screen.getByRole('button', { name: /RTL single/ });
    await user.click(singleTrigger);
    const singleGrid = await screen.findByRole('grid', { name: 'June 2026' });
    expect(singleGrid.closest('[dir]')).toHaveAttribute('dir', 'rtl');
    const jun15 = singleGrid.querySelector<HTMLButtonElement>('button[data-date="2026-06-15"]')!;
    await waitFor(() => expect(jun15).toHaveFocus());
    await user.keyboard('{ArrowLeft}');
    const jun16 = singleGrid.querySelector<HTMLButtonElement>('button[data-date="2026-06-16"]')!;
    await waitFor(() => expect(jun16).toHaveFocus());
    await user.keyboard('{Escape}');

    const rangeTrigger = screen.getByRole('button', { name: /RTL range/ });
    await user.click(rangeTrigger);
    const rangeGrid = await screen.findByRole('grid', { name: 'June 2026' });
    expect(rangeGrid.closest('[dir]')).toHaveAttribute('dir', 'rtl');
    const jun15Range = rangeGrid.querySelector<HTMLButtonElement>(
      'button[data-date="2026-06-15"]',
    )!;
    await waitFor(() => expect(jun15Range).toHaveFocus());
    await user.keyboard('{ArrowLeft}');
    const jun16Range = rangeGrid.querySelector<HTMLButtonElement>(
      'button[data-date="2026-06-16"]',
    )!;
    await waitFor(() => expect(jun16Range).toHaveFocus());
  });
});
