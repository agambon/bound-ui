import { useSyncExternalStore } from 'react';
import {
  resolveThemeMode,
  type ColorScheme,
  type ContrastMode,
  type ContrastPreference,
  type DensityMode,
  type MotionMode,
  type MotionPreference,
  type ThemeMode,
  type ThemePreference,
} from '@boundui/contracts/literals';

// `<html data-theme>`, `<html data-contrast>`, `<html data-density>`, and `<html data-motion>`
// are the document-level source of truth. The inline head script (`@boundui/ui/theme-script`)
// applies stored choices before first paint; this store keeps React, storage, and OS media
// preferences in sync across every axis. Keys are mirrored rather than imported from
// `../theme-script` so `dist/theme-script.js` stays zero-import and client bundles do not pull
// the head script string at runtime.
export const THEME_STORAGE_KEY = 'bound-theme' as const;
export const CONTRAST_STORAGE_KEY = 'bound-contrast' as const;
export const DENSITY_STORAGE_KEY = 'bound-density' as const;
export const MOTION_STORAGE_KEY = 'bound-motion' as const;
const DARK_QUERY = '(prefers-color-scheme: dark)';
const MORE_CONTRAST_QUERY = '(prefers-contrast: more)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const THEME_COLOR_SELECTOR = 'meta[name="theme-color"]:not([media])';

type StoreAxis = 'theme' | 'contrast' | 'motion' | 'density';

const STORAGE_KEYS: Readonly<Record<StoreAxis, string>> = {
  theme: THEME_STORAGE_KEY,
  contrast: CONTRAST_STORAGE_KEY,
  density: DENSITY_STORAGE_KEY,
  motion: MOTION_STORAGE_KEY,
};

const listeners = new Set<() => void>();
let detachEnvironment: (() => void) | undefined;

function emit(): void {
  for (const listener of listeners) listener();
}

export function isColorScheme(value: unknown): value is ColorScheme {
  return value === 'light' || value === 'dark';
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || isColorScheme(value);
}

export function isContrastMode(value: unknown): value is ContrastMode {
  return value === 'standard' || value === 'high';
}

export function isContrastPreference(value: unknown): value is ContrastPreference {
  return value === 'system' || isContrastMode(value);
}

export function isDensityMode(value: unknown): value is DensityMode {
  return value === 'comfortable' || value === 'compact';
}

function isStoredMotion(value: unknown): value is Exclude<MotionPreference, 'system'> {
  return value === 'full' || value === 'reduced';
}

export function isMotionMode(value: unknown): value is MotionMode {
  return isStoredMotion(value) || value === 'none';
}

export function isMotionPreference(value: unknown): value is MotionPreference {
  return value === 'system' || isStoredMotion(value);
}

function queryMedia(query: string): MediaQueryList | undefined {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query)
    : undefined;
}

/**
 * Matches `color-scheme` and every un-media-scoped `<meta name="theme-color">` tag to the painted
 * palette using `data-light`, `data-dark`, `data-light-contrast`, and `data-dark-contrast`
 * attributes, mirroring `THEME_INIT_SCRIPT`.
 */
function syncThemeColor(): void {
  if (typeof document === 'undefined') return;
  const scheme = readResolvedColorScheme();
  const theme = resolveThemeMode(scheme, readResolvedContrast());
  document.documentElement.style.colorScheme = scheme;
  for (const meta of document.querySelectorAll<HTMLMetaElement>(THEME_COLOR_SELECTOR)) {
    const color = meta.getAttribute(`data-${theme}`);
    if (color) meta.content = color;
  }
}

function applyAxis(axis: StoreAxis, value: string): void {
  if (typeof document === 'undefined') return;
  const { dataset } = document.documentElement;
  if (value === 'system') delete dataset[axis];
  else dataset[axis] = value;
  if (axis === 'theme' || axis === 'contrast') syncThemeColor();
}

function readAxis<T extends string>(
  axis: StoreAxis,
  guard: (value: unknown) => value is T,
): T | undefined {
  const value =
    typeof document === 'undefined' ? undefined : document.documentElement.dataset[axis];
  return guard(value) ? value : undefined;
}

function setAxisPreference(axis: StoreAxis, value: string): void {
  applyAxis(axis, value);
  if (typeof window !== 'undefined') {
    try {
      const key = STORAGE_KEYS[axis];
      if (value === 'system') window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch {
      // Storage can be unavailable (private mode, blocked cookies); the choice still applies this visit.
    }
  }
  emit();
}

const STORAGE_AXES = [
  ['theme', isColorScheme, 'system'],
  ['contrast', isContrastMode, 'system'],
  ['motion', isStoredMotion, 'system'],
  ['density', isDensityMode, 'comfortable'],
] as const;

function onEnvironmentChange(): void {
  syncThemeColor();
  emit();
}

function attachEnvironment(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  syncThemeColor();
  const queries = [DARK_QUERY, MORE_CONTRAST_QUERY, REDUCED_MOTION_QUERY].map(queryMedia);
  const onStorage = (event: StorageEvent) => {
    if (event.storageArea) {
      try {
        if (event.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
    }
    let changed = false;
    for (const [axis, guard, fallback] of STORAGE_AXES) {
      if (event.key === null || event.key === STORAGE_KEYS[axis]) {
        applyAxis(axis, event.key !== null && guard(event.newValue) ? event.newValue : fallback);
        changed = true;
      }
    }
    if (changed) emit();
  };
  for (const query of queries) query?.addEventListener('change', onEnvironmentChange);
  window.addEventListener('storage', onStorage);
  return () => {
    for (const query of queries) query?.removeEventListener('change', onEnvironmentChange);
    window.removeEventListener('storage', onStorage);
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  detachEnvironment ??= attachEnvironment();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      detachEnvironment?.();
      detachEnvironment = undefined;
    }
  };
}

function readPreference(): ThemePreference {
  return readAxis('theme', isColorScheme) ?? 'system';
}

function readContrastPreference(): ContrastPreference {
  return readAxis('contrast', isContrastMode) ?? 'system';
}

function readMotionPreference(): MotionPreference {
  return readAxis('motion', isStoredMotion) ?? 'system';
}

function readResolvedColorScheme(): ColorScheme {
  return readAxis('theme', isColorScheme) ?? (queryMedia(DARK_QUERY)?.matches ? 'dark' : 'light');
}

function readResolvedContrast(): ContrastMode {
  return (
    readAxis('contrast', isContrastMode) ??
    (queryMedia(MORE_CONTRAST_QUERY)?.matches ? 'high' : 'standard')
  );
}

function readResolvedMotion(): MotionMode {
  return (
    readAxis('motion', isMotionMode) ??
    (queryMedia(REDUCED_MOTION_QUERY)?.matches ? 'reduced' : 'full')
  );
}

/** The token palette the page currently paints, mirroring the media queries in tokens.css. */
function readResolvedTheme(): ThemeMode {
  return resolveThemeMode(readResolvedColorScheme(), readResolvedContrast());
}

function readDensity(): DensityMode {
  return readAxis('density', isDensityMode) ?? 'comfortable';
}

export function setThemePreference(preference: ThemePreference): void {
  setAxisPreference('theme', preference);
}

export function resetThemePreference(): void {
  setThemePreference('system');
}

export function setContrastPreference(preference: ContrastPreference): void {
  setAxisPreference('contrast', preference);
}

export function resetContrastPreference(): void {
  setContrastPreference('system');
}

export function setMotionPreference(preference: MotionPreference): void {
  setAxisPreference('motion', preference);
}

export function resetMotionPreference(): void {
  setMotionPreference('system');
}

export function setDensity(density: DensityMode): void {
  setAxisPreference('density', density);
}

function useAxis<T>(read: () => T, server: T): T {
  return useSyncExternalStore(subscribe, read, () => server);
}

// Server snapshots match the static HTML; React re-renders with stored choices after hydration.
export function useThemePreference(): ThemePreference {
  return useAxis(readPreference, 'system');
}

export function useResolvedColorScheme(): ColorScheme {
  return useAxis(readResolvedColorScheme, 'light');
}

export function useContrastPreference(): ContrastPreference {
  return useAxis(readContrastPreference, 'system');
}

export function useResolvedContrast(): ContrastMode {
  return useAxis(readResolvedContrast, 'standard');
}

export function useResolvedTheme(): ThemeMode {
  return useAxis(readResolvedTheme, 'light');
}

export function useMotionPreference(): MotionPreference {
  return useAxis(readMotionPreference, 'system');
}

/** Document-level resolved motion mode. Use `resolveMotionForElement` for scoped `ThemeProvider` subtrees. */
export function useResolvedMotion(): MotionMode {
  return useAxis(readResolvedMotion, 'full');
}

export function useDensity(): DensityMode {
  return useAxis(readDensity, 'comfortable');
}
