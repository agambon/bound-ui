import type { ReactNode } from 'react';
import { BoundAnchor } from '../../theme/link-context';
import { cx } from '../shared/cx';
import { StrokeGlyph } from '../shared/icons';
import styles from './Pagination.module.css';

export type PaginationModeProps =
  | {
      onPageChange: (page: number) => void;
      hrefForPage?: never;
    }
  | {
      hrefForPage: (page: number) => string;
      onPageChange?: never;
    };

export type PaginationProps = PaginationModeProps & {
  page: number;
  totalPages: number;
  label?: string | undefined;
  siblingCount?: number | undefined;
};

type PaginationToken = number | 'ellipsis-start' | 'ellipsis-end';

function range(start: number, end: number): number[] {
  const result: number[] = [];
  for (let value = start; value <= end; value += 1) {
    result.push(value);
  }
  return result;
}

/**
 * Computes a stable compact page list (`1 ... prev current next ... last`) that never hides a
 * single page behind an ellipsis and keeps slot count steady across boundary pages.
 */
function buildPaginationTokens(
  currentPage: number,
  totalPages: number,
  siblingCount: number,
): readonly PaginationToken[] {
  const totalSlots = siblingCount * 2 + 5;
  if (totalPages <= totalSlots) {
    return range(1, totalPages);
  }

  const leftSibling = Math.max(currentPage - siblingCount, 1);
  const rightSibling = Math.min(currentPage + siblingCount, totalPages);
  const showLeftEllipsis = leftSibling > 3;
  const showRightEllipsis = rightSibling < totalPages - 2;

  if (!showLeftEllipsis && showRightEllipsis) {
    const leftCount = 3 + siblingCount * 2;
    return [...range(1, leftCount), 'ellipsis-end', totalPages];
  }

  if (showLeftEllipsis && !showRightEllipsis) {
    const rightCount = 3 + siblingCount * 2;
    return [1, 'ellipsis-start', ...range(totalPages - rightCount + 1, totalPages)];
  }

  return [1, 'ellipsis-start', ...range(leftSibling, rightSibling), 'ellipsis-end', totalPages];
}

function ChevronLeftIcon() {
  return (
    <span className={styles.icon} aria-hidden="true">
      <StrokeGlyph d="M10 4 6 8l4 4" />
    </span>
  );
}

function ChevronRightIcon() {
  return (
    <span className={styles.icon} aria-hidden="true">
      <StrokeGlyph d="M6 4l4 4-4 4" />
    </span>
  );
}

function PaginationNavButton({
  targetPage,
  disabled,
  ariaLabel,
  hrefForPage,
  onPageChange,
  children,
}: {
  targetPage: number;
  disabled: boolean;
  ariaLabel: string;
  hrefForPage?: ((page: number) => string) | undefined;
  onPageChange?: ((page: number) => void) | undefined;
  children: ReactNode;
}) {
  const navClass = cx(styles.control, styles.navControl);
  return (
    <li className={styles.item}>
      {hrefForPage !== undefined ? (
        disabled ? (
          <span
            role="link"
            aria-disabled="true"
            aria-label={ariaLabel}
            className={cx(navClass, styles.disabled)}
          >
            {children}
          </span>
        ) : (
          <BoundAnchor href={hrefForPage(targetPage)} className={navClass} aria-label={ariaLabel}>
            {children}
          </BoundAnchor>
        )
      ) : (
        <button
          type="button"
          className={navClass}
          disabled={disabled}
          aria-label={ariaLabel}
          onClick={() => onPageChange?.(targetPage)}
        >
          {children}
        </button>
      )}
    </li>
  );
}

/**
 * Compact multi-page navigation rendered inside a `<nav>` landmark.
 * Renders anchor links (via ThemeProvider's `linkComponent` adapter) when `hrefForPage` is
 * supplied, or native buttons driving `onPageChange` otherwise.
 */
export function Pagination({
  page,
  totalPages,
  onPageChange,
  hrefForPage,
  label = 'Pagination',
  siblingCount = 1,
}: PaginationProps) {
  const safeTotal = Math.max(1, Number.isFinite(totalPages) ? Math.floor(totalPages) : 1);
  const currentPage = Math.min(
    safeTotal,
    Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1),
  );
  const safeSiblingCount = Math.max(
    0,
    Number.isFinite(siblingCount) ? Math.floor(siblingCount) : 1,
  );

  const tokens = buildPaginationTokens(currentPage, safeTotal, safeSiblingCount);
  const isFirst = currentPage <= 1;
  const isLast = currentPage >= safeTotal;
  const previousPage = Math.max(1, currentPage - 1);
  const nextPage = Math.min(safeTotal, currentPage + 1);

  return (
    <nav aria-label={label} className={styles.nav}>
      <ul className={styles.list}>
        <PaginationNavButton
          targetPage={previousPage}
          disabled={isFirst}
          ariaLabel="Previous page"
          hrefForPage={hrefForPage}
          onPageChange={onPageChange}
        >
          <ChevronLeftIcon />
          Previous
        </PaginationNavButton>

        {tokens.map((token) => {
          if (token === 'ellipsis-start' || token === 'ellipsis-end') {
            return (
              <li key={token} className={styles.item}>
                <span className={styles.ellipsis} aria-hidden="true">
                  {'\u2026'}
                </span>
              </li>
            );
          }

          const isCurrent = token === currentPage;
          const pageClass = cx(styles.control, isCurrent && styles.current);

          return (
            <li key={token} className={styles.item}>
              {hrefForPage !== undefined ? (
                <BoundAnchor
                  href={hrefForPage(token)}
                  className={pageClass}
                  aria-current={isCurrent ? 'page' : undefined}
                  aria-label={`Page ${token}`}
                >
                  {token}
                </BoundAnchor>
              ) : (
                <button
                  type="button"
                  className={pageClass}
                  aria-current={isCurrent ? 'page' : undefined}
                  aria-label={`Page ${token}`}
                  onClick={() => {
                    if (!isCurrent) onPageChange?.(token);
                  }}
                >
                  {token}
                </button>
              )}
            </li>
          );
        })}

        <PaginationNavButton
          targetPage={nextPage}
          disabled={isLast}
          ariaLabel="Next page"
          hrefForPage={hrefForPage}
          onPageChange={onPageChange}
        >
          Next
          <ChevronRightIcon />
        </PaginationNavButton>
      </ul>
    </nav>
  );
}
