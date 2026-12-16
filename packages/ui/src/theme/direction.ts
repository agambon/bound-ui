import { createContext, useContext, useSyncExternalStore } from 'react';
import { useDirection } from '@base-ui/react/direction-provider';
import type { Direction } from '@boundui/contracts/literals';

/** Tracks an explicit `dir` prop set by an enclosing `ThemeProvider`. */
export const ExplicitDirectionContext = createContext<Direction | undefined>(undefined);

const dirListeners = new Set<() => void>();
let dirObserver: MutationObserver | undefined;

function readDocumentDirection(): Direction {
  if (typeof document === 'undefined') return 'ltr';
  const root = document.documentElement;
  const attr = root.dir.trim().toLowerCase();
  if (attr === 'rtl') return 'rtl';
  if (attr === 'ltr') return 'ltr';
  // Resolve dir="auto" or stylesheet-driven direction via computed style when available.
  if (typeof getComputedStyle === 'function') {
    const computed = getComputedStyle(root).direction;
    if (computed === 'rtl') return 'rtl';
  }
  return 'ltr';
}

function subscribeDocumentDirection(listener: () => void): () => void {
  dirListeners.add(listener);
  if (!dirObserver && typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
    dirObserver = new MutationObserver(() => {
      for (const notify of dirListeners) notify();
    });
    dirObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] });
  }
  return () => {
    dirListeners.delete(listener);
    if (dirListeners.size === 0 && dirObserver) {
      dirObserver.disconnect();
      dirObserver = undefined;
    }
  };
}

/** Subscribes to `<html dir="...">` changes, handling `rtl`, `ltr`, and `auto` with `'ltr'` SSR snapshot. */
export function useDocumentDirection(): Direction {
  return useSyncExternalStore(subscribeDocumentDirection, readDocumentDirection, () => 'ltr');
}

/**
 * Resolves the active reading direction for `@boundui/ui` components:
 * explicit `ThemeProvider dir`, then an external Base UI `DirectionProvider direction="rtl"`,
 * then `<html dir="...">` via `useDocumentDirection()`.
 */
export function useBoundDirection(): Direction {
  const explicitDir = useContext(ExplicitDirectionContext);
  const baseDir = useDirection();
  const documentDir = useDocumentDirection();
  return explicitDir ?? (baseDir === 'rtl' ? 'rtl' : documentDir);
}
