/// <reference types="@testing-library/jest-dom/vitest" />
import { StrictMode, useState, type ReactNode } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Breadcrumbs } from '../src/components/breadcrumbs/Breadcrumbs';
import { buttonClass } from '../src/components/button/Button';
import { Link } from '../src/components/link/Link';
import linkStyles from '../src/components/link/Link.module.css';
import { LinkButton } from '../src/components/link-button/LinkButton';
import { Pagination } from '../src/components/pagination/Pagination';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import type { BoundLinkRenderProps } from '../src/theme/link-context';

afterEach(cleanup);

function CustomRouterLink({ href, children, ...rest }: BoundLinkRenderProps) {
  return (
    <a href={href} data-router-link="custom" {...rest}>
      {children}
    </a>
  );
}

function renderWithProvider(ui: ReactNode, options?: { linkComponent?: typeof CustomRouterLink }) {
  const user = userEvent.setup();
  const result = render(
    <StrictMode>
      <ThemeProvider theme="light" linkComponent={options?.linkComponent}>
        {ui}
      </ThemeProvider>
    </StrictMode>,
  );
  return { ...result, user };
}

describe('Link', () => {
  it('renders inline by default, supports subtle variant, and forwards ariaCurrent', () => {
    renderWithProvider(
      <>
        <Link href="/tokens">Tokens</Link>
        <Link href="/docs" variant="subtle" ariaCurrent="page">
          Docs
        </Link>
      </>,
    );

    const inlineLink = screen.getByRole('link', { name: 'Tokens' });
    expect(inlineLink).toHaveAttribute('href', '/tokens');
    expect(inlineLink).toHaveClass(linkStyles.link ?? '', linkStyles.inline ?? '');
    expect(inlineLink).not.toHaveAttribute('target');
    expect(inlineLink).not.toHaveAttribute('rel');
    expect(inlineLink).not.toHaveAttribute('aria-current');

    const subtleLink = screen.getByRole('link', { name: 'Docs' });
    expect(subtleLink).toHaveAttribute('href', '/docs');
    expect(subtleLink).toHaveClass(linkStyles.link ?? '', linkStyles.subtle ?? '');
    expect(subtleLink).toHaveAttribute('aria-current', 'page');
  });

  it('sets target, rel, hidden arrow cue, and new-tab notice when external is true', () => {
    renderWithProvider(
      <Link href="https://example.com/spec" external>
        WCAG spec
      </Link>,
    );

    const link = screen.getByRole('link', { name: 'WCAG spec (opens in a new tab)' });
    expect(link).toHaveAttribute('href', 'https://example.com/spec');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    const arrow = link.querySelector('svg');
    expect(arrow).not.toBeNull();
    expect(arrow).toHaveAttribute('aria-hidden', 'true');
    expect(arrow?.parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(within(link).getByText('(opens in a new tab)')).toBeInTheDocument();
  });

  it('uses ThemeProvider linkComponent for internal links and native anchors for external links', () => {
    renderWithProvider(
      <>
        <Link href="/components">Components</Link>
        <ThemeProvider theme="dark" scoped>
          <Link href="/tokens">Nested tokens</Link>
        </ThemeProvider>
        <Link href="https://example.com" external>
          External docs
        </Link>
      </>,
      { linkComponent: CustomRouterLink },
    );

    const internal = screen.getByRole('link', { name: 'Components' });
    expect(internal).toHaveAttribute('data-router-link', 'custom');

    const nested = screen.getByRole('link', { name: 'Nested tokens' });
    expect(nested).toHaveAttribute('data-router-link', 'custom');

    const external = screen.getByRole('link', { name: 'External docs (opens in a new tab)' });
    expect(external).not.toHaveAttribute('data-router-link');
    expect(external).toHaveAttribute('target', '_blank');
    expect(external).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('bypasses linkComponent for scheme-qualified and protocol-relative URLs without external', () => {
    renderWithProvider(
      <>
        <Link href="/tokens">Relative route</Link>
        <Link href="mailto:team@example.com">Email team</Link>
        <Link href="tel:+15550100">Call team</Link>
        <Link href="https://example.com/same-tab">Same tab off-site</Link>
        <Link href="//cdn.example.com/spec">Protocol relative</Link>
      </>,
      { linkComponent: CustomRouterLink },
    );

    expect(screen.getByRole('link', { name: 'Relative route' })).toHaveAttribute(
      'data-router-link',
      'custom',
    );
    for (const name of ['Email team', 'Call team', 'Same tab off-site', 'Protocol relative']) {
      const link = screen.getByRole('link', { name });
      expect(link).not.toHaveAttribute('data-router-link');
      expect(link).not.toHaveAttribute('target');
    }
  });
});

describe('ThemeProvider stability', () => {
  it('preserves child component state when theme, density, and linkComponent toggle between undefined and defined', async () => {
    function StatefulCounter() {
      const [count, setCount] = useState(0);
      return (
        <div>
          <button type="button" onClick={() => setCount((c) => c + 1)}>
            Count: {count}
          </button>
          <Link href="/tokens">Tokens</Link>
        </div>
      );
    }

    const user = userEvent.setup();
    const { rerender } = render(
      <StrictMode>
        <ThemeProvider>
          <StatefulCounter />
        </ThemeProvider>
      </StrictMode>,
    );

    await user.click(screen.getByRole('button', { name: 'Count: 0' }));
    expect(screen.getByRole('button', { name: 'Count: 1' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tokens' })).not.toHaveAttribute('data-router-link');

    rerender(
      <StrictMode>
        <ThemeProvider theme="dark" density="compact" linkComponent={CustomRouterLink}>
          <StatefulCounter />
        </ThemeProvider>
      </StrictMode>,
    );

    expect(screen.getByRole('button', { name: 'Count: 1' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tokens' })).toHaveAttribute(
      'data-router-link',
      'custom',
    );
  });
});

describe('LinkButton', () => {
  it('reuses buttonClass for variants and sizes with secondary and md defaults', () => {
    renderWithProvider(
      <>
        <LinkButton href="/default">Default</LinkButton>
        <LinkButton href="/start" variant="primary" size="lg">
          Get started
        </LinkButton>
        <LinkButton href="/remove" variant="destructive" size="sm">
          Revoke
        </LinkButton>
      </>,
    );

    const defaultLink = screen.getByRole('link', { name: 'Default' });
    expect(defaultLink.className).toBe(buttonClass('secondary', 'md'));
    expect(defaultLink).toHaveAttribute('href', '/default');

    const primaryLarge = screen.getByRole('link', { name: 'Get started' });
    expect(primaryLarge.className).toBe(buttonClass('primary', 'lg'));

    const destructiveSmall = screen.getByRole('link', { name: 'Revoke' });
    expect(destructiveSmall.className).toBe(buttonClass('destructive', 'sm'));
  });

  it('applies external link semantics and respects custom linkComponent only when internal', () => {
    renderWithProvider(
      <>
        <LinkButton href="/checker" variant="ghost">
          Code Checker
        </LinkButton>
        <LinkButton href="https://example.com/repo" variant="primary" external>
          GitHub
        </LinkButton>
      </>,
      { linkComponent: CustomRouterLink },
    );

    const internal = screen.getByRole('link', { name: 'Code Checker' });
    expect(internal).toHaveAttribute('data-router-link', 'custom');
    expect(internal.className).toBe(buttonClass('ghost', 'md'));

    const external = screen.getByRole('link', { name: 'GitHub (opens in a new tab)' });
    expect(external).not.toHaveAttribute('data-router-link');
    expect(external).toHaveAttribute('target', '_blank');
    expect(external).toHaveAttribute('rel', 'noopener noreferrer');
    expect(external.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('supports fullWidth and forwards ariaCurrent="page"', () => {
    renderWithProvider(
      <LinkButton href="/pricing" variant="primary" fullWidth ariaCurrent="page">
        Current plan
      </LinkButton>,
    );

    const link = screen.getByRole('link', { name: 'Current plan' });
    expect(link.className).toBe(buttonClass('primary', 'md', false, true));
    expect(link).toHaveAttribute('aria-current', 'page');
  });
});

describe('Breadcrumbs', () => {
  it('renders a nav landmark with ordered list, hidden separators, and aria-current only on the last item', () => {
    renderWithProvider(
      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Section' },
          { label: 'Components', href: '/components' },
          { label: 'Breadcrumbs', href: '/components/breadcrumbs' },
        ]}
      />,
    );

    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const list = within(nav).getByRole('list');
    expect(list.tagName).toBe('OL');

    const listItems = within(list).getAllByRole('listitem');
    expect(listItems).toHaveLength(4);

    expect(within(nav).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(within(nav).getByRole('link', { name: 'Components' })).toHaveAttribute(
      'href',
      '/components',
    );

    const staticAncestor = within(nav).getByText('Section');
    expect(staticAncestor.tagName).toBe('SPAN');
    expect(staticAncestor).not.toHaveAttribute('aria-current');

    const current = within(nav).getByText('Breadcrumbs');
    expect(current.tagName).toBe('SPAN');
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(nav.querySelectorAll('[aria-current="page"]')).toHaveLength(1);

    const separators = within(nav).getAllByText('/');
    expect(separators).toHaveLength(3);
    for (const separator of separators) {
      expect(separator).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('supports custom landmark label and ThemeProvider linkComponent', () => {
    renderWithProvider(
      <Breadcrumbs
        label="Documentation trail"
        items={[{ label: 'Docs', href: '/docs' }, { label: 'Navigation' }]}
      />,
      { linkComponent: CustomRouterLink },
    );

    const nav = screen.getByRole('navigation', { name: 'Documentation trail' });
    const link = within(nav).getByRole('link', { name: 'Docs' });
    expect(link).toHaveAttribute('data-router-link', 'custom');
    expect(link).toHaveAttribute('href', '/docs');
  });
});

describe('Pagination', () => {
  it('fires onPageChange on clicks, marks active page with aria-current, and disables boundary buttons', async () => {
    const onPageChange = vi.fn();
    const { user, rerender } = renderWithProvider(
      <Pagination page={1} totalPages={5} onPageChange={onPageChange} />,
    );

    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    const prev = within(nav).getByRole('button', { name: 'Previous page' });
    const next = within(nav).getByRole('button', { name: 'Next page' });
    expect(prev).toBeDisabled();
    expect(next).not.toBeDisabled();

    const page1 = within(nav).getByRole('button', { name: 'Page 1' });
    expect(page1).toHaveAttribute('aria-current', 'page');
    await user.click(page1);
    expect(onPageChange).not.toHaveBeenCalled();

    await user.click(within(nav).getByRole('button', { name: 'Page 3' }));
    expect(onPageChange).toHaveBeenLastCalledWith(3);

    await user.click(next);
    expect(onPageChange).toHaveBeenLastCalledWith(2);

    rerender(
      <StrictMode>
        <ThemeProvider theme="light">
          <Pagination page={5} totalPages={5} onPageChange={onPageChange} />
        </ThemeProvider>
      </StrictMode>,
    );

    expect(screen.getByRole('button', { name: 'Previous page' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Page 5' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPageChange).toHaveBeenLastCalledWith(4);
  });

  it('renders compact ellipses on 20 pages and clamps out-of-range page numbers', () => {
    const onPageChange = vi.fn();
    const { rerender } = renderWithProvider(
      <Pagination page={10} totalPages={20} onPageChange={onPageChange} />,
    );

    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    const pageButtons = within(nav)
      .getAllByRole('button')
      .map((btn) => btn.textContent?.trim());
    expect(pageButtons).toEqual(['Previous', '1', '9', '10', '11', '20', 'Next']);
    expect(within(nav).getByRole('button', { name: 'Page 10' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const ellipses = within(nav).getAllByText('\u2026');
    expect(ellipses).toHaveLength(2);
    for (const ellipsis of ellipses) {
      expect(ellipsis).toHaveAttribute('aria-hidden', 'true');
    }

    rerender(
      <StrictMode>
        <ThemeProvider theme="light">
          <Pagination page={99} totalPages={20} onPageChange={onPageChange} />
        </ThemeProvider>
      </StrictMode>,
    );
    expect(screen.getByRole('button', { name: 'Page 20' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getAllByText('\u2026')).toHaveLength(1);
  });

  it('renders anchor links via linkComponent when hrefForPage is provided', () => {
    renderWithProvider(
      <Pagination
        page={1}
        totalPages={10}
        hrefForPage={(page) => `/results?page=${page}`}
        label="Results pagination"
      />,
      { linkComponent: CustomRouterLink },
    );

    const nav = screen.getByRole('navigation', { name: 'Results pagination' });
    expect(within(nav).queryByRole('button')).toBeNull();

    const prevDisabled = within(nav).getByRole('link', { name: 'Previous page' });
    expect(prevDisabled).toHaveAttribute('aria-disabled', 'true');
    expect(prevDisabled).not.toHaveAttribute('href');

    const page1 = within(nav).getByRole('link', { name: 'Page 1' });
    expect(page1).toHaveAttribute('href', '/results?page=1');
    expect(page1).toHaveAttribute('aria-current', 'page');
    expect(page1).toHaveAttribute('data-router-link', 'custom');

    const page2 = within(nav).getByRole('link', { name: 'Page 2' });
    expect(page2).toHaveAttribute('href', '/results?page=2');
    expect(page2).toHaveAttribute('data-router-link', 'custom');

    const next = within(nav).getByRole('link', { name: 'Next page' });
    expect(next).toHaveAttribute('href', '/results?page=2');
    expect(next).toHaveAttribute('data-router-link', 'custom');
  });
});
