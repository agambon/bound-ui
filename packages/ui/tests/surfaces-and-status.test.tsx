import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Avatar } from '../src/components/avatar/Avatar';
import avatarStyles from '../src/components/avatar/Avatar.module.css';
import { Button } from '../src/components/button/Button';
import { Card } from '../src/components/card/Card';
import cardStyles from '../src/components/card/Card.module.css';
import { Separator } from '../src/components/separator/Separator';
import separatorStyles from '../src/components/separator/Separator.module.css';
import { Skeleton } from '../src/components/skeleton/Skeleton';
import skeletonStyles from '../src/components/skeleton/Skeleton.module.css';
import { Spinner } from '../src/components/spinner/Spinner';
import spinnerStyles from '../src/components/spinner/Spinner.module.css';
import a11y from '../src/styles/a11y.module.css';
import { renderUi } from './render';

function cssClass(value: string | undefined): string {
  expect(value).toBeDefined();
  return value ?? '';
}

describe('Spinner', () => {
  it('renders a status region with a visible label and decorative ring by default', () => {
    renderUi(<Spinner label="Loading invoices" />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading invoices');
    expect(status).toHaveClass(cssClass(spinnerStyles.spinner), cssClass(spinnerStyles.md));

    const ring = status.querySelector('[aria-hidden="true"]');
    expect(ring).toBeInTheDocument();
    expect(ring).toHaveClass(cssClass(spinnerStyles.ring));

    const label = screen.getByText('Loading invoices');
    expect(label).not.toHaveClass(cssClass(a11y.srOnly));
  });

  it('visually hides the label when labelHidden is true while keeping it in the status region', () => {
    renderUi(<Spinner label="Refreshing tokens" labelHidden />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Refreshing tokens');
    expect(screen.getByText('Refreshing tokens')).toHaveClass(cssClass(a11y.srOnly));
  });

  it.each(['sm', 'md', 'lg'] as const)('applies the %s size class', (size) => {
    renderUi(<Spinner label="Saving" size={size} />);
    expect(screen.getByRole('status')).toHaveClass(cssClass(spinnerStyles[size]));
  });
});

describe('Skeleton', () => {
  it('renders an aria-hidden animated full-width medium text bar by default', () => {
    const { container } = renderUi(<Skeleton />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const bar = container.querySelector(`.${cssClass(skeletonStyles.skeleton)}`);
    expect(bar).toBeInTheDocument();
    expect(bar?.tagName).toBe('DIV');
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    expect(bar).toHaveClass(
      cssClass(skeletonStyles.skeleton),
      cssClass(skeletonStyles.text),
      cssClass(skeletonStyles.md),
      cssClass(skeletonStyles.widthFull),
      cssClass(skeletonStyles.animated),
    );
  });

  it.each(['text', 'block', 'circle'] as const)('applies the %s shape class', (shape) => {
    const { container } = renderUi(<Skeleton shape={shape} />);
    const bar = container.querySelector(`.${cssClass(skeletonStyles.skeleton)}`);
    expect(bar).toHaveClass(cssClass(skeletonStyles[shape]));
  });

  it.each(['sm', 'md', 'lg'] as const)('applies the %s size class', (size) => {
    const { container } = renderUi(<Skeleton shape="block" size={size} />);
    const bar = container.querySelector(`.${cssClass(skeletonStyles.skeleton)}`);
    expect(bar).toHaveClass(cssClass(skeletonStyles[size]));
  });

  it.each([
    ['quarter', skeletonStyles.widthQuarter],
    ['half', skeletonStyles.widthHalf],
    ['three-quarters', skeletonStyles.widthThreeQuarters],
    ['full', skeletonStyles.widthFull],
  ] as const)('applies the %s width class to text and block shapes', (width, expectedClass) => {
    const { container: textContainer } = renderUi(<Skeleton shape="text" width={width} />);
    const textBar = textContainer.querySelector(`.${cssClass(skeletonStyles.skeleton)}`);
    expect(textBar).toHaveClass(cssClass(expectedClass));

    const { container: blockContainer } = renderUi(<Skeleton shape="block" width={width} />);
    const blockBar = blockContainer.querySelector(`.${cssClass(skeletonStyles.skeleton)}`);
    expect(blockBar).toHaveClass(cssClass(expectedClass));
  });

  it('keeps circle placeholders square by ignoring width presets', () => {
    const { container } = renderUi(<Skeleton shape="circle" size="lg" width="quarter" />);
    const circle = container.querySelector(`.${cssClass(skeletonStyles.skeleton)}`);
    expect(circle).toHaveClass(cssClass(skeletonStyles.circle), cssClass(skeletonStyles.lg));
    expect(circle).not.toHaveClass(cssClass(skeletonStyles.widthQuarter));
    expect(circle).not.toHaveClass(cssClass(skeletonStyles.widthFull));
  });

  it('renders a stacked multi-line text skeleton with a shortened final line', () => {
    const { container } = renderUi(<Skeleton shape="text" size="sm" width="half" lines={4} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const stack = container.querySelector(`.${cssClass(skeletonStyles.stack)}`);
    expect(stack).toBeInTheDocument();
    expect(stack).toHaveAttribute('aria-hidden', 'true');
    expect(stack).toHaveClass(cssClass(skeletonStyles.widthHalf));

    const bars = [...(stack?.querySelectorAll(`.${cssClass(skeletonStyles.skeleton)}`) ?? [])];
    expect(bars).toHaveLength(4);
    for (const [index, bar] of bars.entries()) {
      expect(bar).toHaveAttribute('aria-hidden', 'true');
      expect(bar).toHaveClass(
        cssClass(skeletonStyles.text),
        cssClass(skeletonStyles.sm),
        cssClass(skeletonStyles.animated),
      );
      if (index === bars.length - 1) {
        expect(bar).toHaveClass(cssClass(skeletonStyles.lastLine));
        expect(bar).not.toHaveClass(cssClass(skeletonStyles.widthFull));
      } else {
        expect(bar).toHaveClass(cssClass(skeletonStyles.widthFull));
        expect(bar).not.toHaveClass(cssClass(skeletonStyles.lastLine));
      }
    }
  });

  it('renders a single placeholder when lines is passed to non-text shapes', () => {
    const { container: blockContainer } = renderUi(<Skeleton shape="block" lines={3} />);
    expect(blockContainer.querySelector(`.${cssClass(skeletonStyles.stack)}`)).toBeNull();
    expect(blockContainer.querySelectorAll(`.${cssClass(skeletonStyles.skeleton)}`)).toHaveLength(
      1,
    );

    const { container: circleContainer } = renderUi(<Skeleton shape="circle" lines={3} />);
    expect(circleContainer.querySelector(`.${cssClass(skeletonStyles.stack)}`)).toBeNull();
    expect(circleContainer.querySelectorAll(`.${cssClass(skeletonStyles.skeleton)}`)).toHaveLength(
      1,
    );
  });

  it('omits the animation class when animated is false', () => {
    const { container: singleContainer } = renderUi(<Skeleton animated={false} />);
    const singleBar = singleContainer.querySelector(`.${cssClass(skeletonStyles.skeleton)}`);
    expect(singleBar).not.toHaveClass(cssClass(skeletonStyles.animated));

    const { container: stackContainer } = renderUi(
      <Skeleton shape="text" lines={3} animated={false} />,
    );
    const bars = [...stackContainer.querySelectorAll(`.${cssClass(skeletonStyles.skeleton)}`)];
    expect(bars).toHaveLength(3);
    for (const bar of bars) {
      expect(bar).not.toHaveClass(cssClass(skeletonStyles.animated));
    }
  });

  it('wraps labeled skeletons in role="status" with srOnly text while keeping bars aria-hidden', () => {
    renderUi(<Skeleton shape="text" lines={3} label="Loading article summary" />);
    const status = screen.getByRole('status');
    expect(status.tagName).toBe('DIV');
    expect(status).toHaveTextContent('Loading article summary');

    const srLabel = within(status).getByText('Loading article summary');
    expect(srLabel).toHaveClass(cssClass(a11y.srOnly));

    const stack = status.querySelector(`.${cssClass(skeletonStyles.stack)}`);
    expect(stack).toHaveAttribute('aria-hidden', 'true');
    const bars = [...status.querySelectorAll(`.${cssClass(skeletonStyles.skeleton)}`)];
    expect(bars).toHaveLength(3);
    for (const bar of bars) {
      expect(bar).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('uses an inline status wrapper for labeled circles and treats blank labels as unlabeled', () => {
    renderUi(<Skeleton shape="circle" size="md" label="Loading avatar" />);
    const status = screen.getByRole('status');
    expect(status).toHaveClass(
      cssClass(skeletonStyles.status),
      cssClass(skeletonStyles.statusInline),
    );
    expect(within(status).getByText('Loading avatar')).toHaveClass(cssClass(a11y.srOnly));
    expect(status.querySelector(`.${cssClass(skeletonStyles.circle)}`)).toHaveAttribute(
      'aria-hidden',
      'true',
    );

    const { container } = renderUi(<Skeleton label="   " />);
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(container.querySelector(`.${cssClass(skeletonStyles.skeleton)}`)).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });
});

describe('Avatar', () => {
  it.each([
    ['Bound', 'B', 'Bound'],
    ['Jordan Avery', 'JA', 'Jordan Avery'],
    ['Ada Augusta Lovelace', 'AL', 'Ada Augusta Lovelace'],
    ['  jordan   avery  ', 'JA', 'jordan avery'],
  ])(
    'computes deterministic initials for %s as %s',
    (name, expectedInitials, expectedAccessibleName) => {
      renderUi(<Avatar name={name} />);
      const fallback = screen.getByRole('img', { name: expectedAccessibleName });
      expect(fallback).toHaveAccessibleName(expectedAccessibleName);
      expect(within(fallback).getByText(expectedInitials)).toHaveAttribute('aria-hidden', 'true');
    },
  );

  it('announces the full name once and hides raw initials from assistive technology', () => {
    renderUi(<Avatar name="Jordan Avery" />);
    const images = screen.getAllByRole('img', { name: 'Jordan Avery' });
    expect(images).toHaveLength(1);
    const initials = screen.getByText('JA');
    expect(initials).toHaveAttribute('aria-hidden', 'true');
    expect(images[0]).toHaveAccessibleName('Jordan Avery');
  });

  it('hides decorative avatars from assistive technology', () => {
    const { container } = renderUi(<Avatar name="Jordan Avery" decorative />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    const root = container.querySelector(`.${cssClass(avatarStyles.avatar)}`);
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root).toHaveTextContent('JA');
  });

  it('renders an img with alt text once loaded, and empty alt when decorative', async () => {
    const originalImage = window.Image;
    class LoadedImage {
      complete = true;
      naturalWidth = 64;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', LoadedImage);
    try {
      const { container } = renderUi(
        <>
          <Avatar name="Jordan Avery" src="https://example.com/jordan.jpg" />
          <Avatar name="Jordan Avery" src="https://example.com/jordan.jpg" decorative />
        </>,
      );

      await waitFor(() => {
        const imgs = container.querySelectorAll('img');
        expect(imgs).toHaveLength(2);
      });

      const imgs = [...container.querySelectorAll('img')];
      expect(imgs[0]).toHaveAttribute('alt', 'Jordan Avery');
      expect(imgs[1]).toHaveAttribute('alt', '');
      expect(imgs[1]?.parentElement).toHaveAttribute('aria-hidden', 'true');
    } finally {
      vi.stubGlobal('Image', originalImage);
    }
  });

  it.each(['sm', 'md', 'lg'] as const)('applies the %s size class', (size) => {
    const { container } = renderUi(<Avatar name="Jordan Avery" size={size} />);
    const root = container.querySelector(`.${cssClass(avatarStyles.avatar)}`);
    expect(root).toHaveClass(cssClass(avatarStyles[size]));
  });
});

describe('Card', () => {
  it('renders a section linked to its heading with aria-labelledby when title is provided', () => {
    renderUi(
      <Card
        title="Token coverage"
        description="Measured across light, dark, and AAA themes."
        headerAction={<Button size="sm">Export</Button>}
        footer={<Button variant="primary">Run audit</Button>}
      >
        All contrast pairs pass.
      </Card>,
    );

    const region = screen.getByRole('region', { name: 'Token coverage' });
    expect(region.tagName).toBe('SECTION');
    const heading = within(region).getByRole('heading', { level: 3, name: 'Token coverage' });
    expect(region).toHaveAttribute('aria-labelledby', heading.id);
    expect(
      within(region).getByText('Measured across light, dark, and AAA themes.'),
    ).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Export' })).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Run audit' })).toBeInTheDocument();
    expect(within(region).getByText('All contrast pairs pass.')).toBeInTheDocument();
  });

  it('renders a div without a region landmark when title is omitted', () => {
    const { container } = renderUi(<Card>Plain card content</Card>);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    const card = container.querySelector(`.${cssClass(cardStyles.card)}`);
    expect(card?.tagName).toBe('DIV');
    expect(card).not.toHaveAttribute('aria-labelledby');
    expect(card).toHaveTextContent('Plain card content');
  });

  it.each([2, 3, 4] as const)('renders heading level %i when requested', (level) => {
    renderUi(
      <Card title="Metrics" headingLevel={level}>
        Body
      </Card>,
    );
    expect(screen.getByRole('heading', { level, name: 'Metrics' })).toBeInTheDocument();
  });

  it.each(['canvas', 'subtle', 'elevated'] as const)('applies the %s surface class', (surface) => {
    const { container } = renderUi(<Card surface={surface}>Content</Card>);
    const card = container.querySelector(`.${cssClass(cardStyles.card)}`);
    expect(card).toHaveClass(cssClass(cardStyles[surface]));
  });

  it.each(['none', 'sm', 'md', 'lg'] as const)('applies the %s padding class', (padding) => {
    const { container } = renderUi(<Card padding={padding}>Content</Card>);
    const card = container.querySelector(`.${cssClass(cardStyles.card)}`);
    expect(card).toHaveClass(cssClass(cardStyles[padding]));
  });

  it('keeps independent padding classes and headings when Cards are nested', () => {
    renderUi(
      <Card padding="lg" title="Outer section" headingLevel={2}>
        <Card padding="sm" title="Inner summary" headingLevel={3}>
          Nested detail
        </Card>
      </Card>,
    );

    const outer = screen.getByRole('region', { name: 'Outer section' });
    const inner = screen.getByRole('region', { name: 'Inner summary' });
    expect(outer).toHaveClass(cssClass(cardStyles.lg));
    expect(outer).not.toHaveClass(cssClass(cardStyles.sm));
    expect(inner).toHaveClass(cssClass(cardStyles.sm));
    expect(inner).not.toHaveClass(cssClass(cardStyles.lg));
    expect(within(inner).getByText('Nested detail')).toBeInTheDocument();
  });

  it('renders eyebrow and decorative leading icon without altering the region accessible name', () => {
    renderUi(
      <Card
        eyebrow="Workspace"
        icon={<svg data-testid="card-glyph" />}
        title="Billing profile"
        description="Invoices and tax settings."
        headerAction={<Button size="sm">Manage</Button>}
      >
        Body copy
      </Card>,
    );

    const region = screen.getByRole('region', { name: 'Billing profile' });
    expect(within(region).getByText('Workspace')).toBeInTheDocument();
    const glyph = within(region).getByTestId('card-glyph');
    expect(glyph.parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(within(region).getByRole('button', { name: 'Manage' })).toBeInTheDocument();
  });
});

describe('Separator', () => {
  it('renders a horizontal semantic separator by default', () => {
    renderUi(<Separator />);
    const separator = screen.getByRole('separator');
    expect(separator).toHaveAttribute('aria-orientation', 'horizontal');
    expect(separator).toHaveClass(
      cssClass(separatorStyles.separator),
      cssClass(separatorStyles.horizontal),
    );
  });

  it('renders a vertical semantic separator when orientation is vertical', () => {
    renderUi(<Separator orientation="vertical" />);
    const separator = screen.getByRole('separator');
    expect(separator).toHaveAttribute('aria-orientation', 'vertical');
    expect(separator).toHaveClass(
      cssClass(separatorStyles.separator),
      cssClass(separatorStyles.vertical),
    );
  });

  it('removes the separator role when decorative is true', () => {
    const { container } = renderUi(<Separator orientation="vertical" decorative />);
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
    const rule = container.querySelector(`.${cssClass(separatorStyles.separator)}`);
    expect(rule).toHaveAttribute('role', 'none');
    expect(rule).not.toHaveAttribute('aria-orientation');
    expect(rule).toHaveClass(cssClass(separatorStyles.vertical));
  });
});
