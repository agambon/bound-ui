/// <reference types="node" />
import { createHash } from 'node:crypto';
import { renderToString } from 'react-dom/server';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONTRAST_STORAGE_KEY as SCRIPT_CONTRAST_KEY,
  DENSITY_STORAGE_KEY as SCRIPT_DENSITY_KEY,
  MOTION_STORAGE_KEY as SCRIPT_MOTION_KEY,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY as SCRIPT_THEME_KEY,
} from '../src/theme-script';
import {
  CONTRAST_STORAGE_KEY,
  DENSITY_STORAGE_KEY,
  MOTION_STORAGE_KEY,
  THEME_STORAGE_KEY,
  isColorScheme,
  isContrastMode,
  isContrastPreference,
  isDensityMode,
  isMotionMode,
  isMotionPreference,
  isThemePreference,
  resetContrastPreference,
  resetMotionPreference,
  resetThemePreference,
  setContrastPreference,
  setDensity,
  setMotionPreference,
  setThemePreference,
  useContrastPreference,
  useDensity,
  useMotionPreference,
  useResolvedColorScheme,
  useResolvedContrast,
  useResolvedMotion,
  useResolvedTheme,
  useThemePreference,
} from '../src/theme';
import { Dialog, ThemeProvider } from '../src/index';

const DARK_QUERY = '(prefers-color-scheme: dark)';
const MORE_CONTRAST_QUERY = '(prefers-contrast: more)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// Pinned static CSP hash of THEME_INIT_SCRIPT. Updating the script changes this hash and requires
// reviewing static CSP allowances in downstream deployments.
const EXPECTED_SCRIPT_CSP_HASH = 'sha256-lH+w9zezmoyeM3geMjqxaTM+ULJRARWsTao3QHtnRmY=';

interface MockMediaController {
  setMatch: (query: string, matches: boolean) => void;
}

function installMatchMedia(initial: Record<string, boolean> = {}): MockMediaController {
  const state = new Map<string, boolean>(Object.entries(initial));
  const listenersByQuery = new Map<string, Set<(event: MediaQueryListEvent) => void>>();

  const mock = vi.fn((query: string): MediaQueryList => {
    let listeners = listenersByQuery.get(query);
    if (!listeners) {
      listeners = new Set();
      listenersByQuery.set(query, listeners);
    }
    const queryListeners = listeners;
    const mql = {
      media: query,
      get matches() {
        return state.get(query) ?? false;
      },
      onchange: null,
      addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') {
          queryListeners.add(listener as (event: MediaQueryListEvent) => void);
        }
      },
      removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') {
          queryListeners.delete(listener as (event: MediaQueryListEvent) => void);
        }
      },
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => true,
    } as unknown as MediaQueryList;
    return mql;
  });

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: mock,
  });

  return {
    setMatch(query: string, matches: boolean) {
      state.set(query, matches);
      const event = { media: query, matches } as MediaQueryListEvent;
      for (const listener of listenersByQuery.get(query) ?? []) {
        listener(event);
      }
    },
  };
}

function addThemeColorMeta(attrs: {
  content: string;
  light?: string;
  dark?: string;
  lightContrast?: string;
  darkContrast?: string;
  media?: string;
}): HTMLMetaElement {
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = attrs.content;
  if (attrs.light) meta.setAttribute('data-light', attrs.light);
  if (attrs.dark) meta.setAttribute('data-dark', attrs.dark);
  if (attrs.lightContrast) meta.setAttribute('data-light-contrast', attrs.lightContrast);
  if (attrs.darkContrast) meta.setAttribute('data-dark-contrast', attrs.darkContrast);
  if (attrs.media) meta.setAttribute('media', attrs.media);
  document.head.appendChild(meta);
  return meta;
}

const SAMPLE_METAS = {
  light: '#f8f9fa',
  dark: '#121417',
  lightContrast: '#eff1f4',
  darkContrast: '#0b0e13',
};

function runInitScript(): void {
  const runner = new Function(THEME_INIT_SCRIPT) as () => void;
  runner();
}

function resetDomAndStorage(): void {
  delete document.documentElement.dataset.js;
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.contrast;
  delete document.documentElement.dataset.density;
  delete document.documentElement.dataset.motion;
  document.documentElement.style.colorScheme = '';
  for (const meta of document.head.querySelectorAll('meta[name="theme-color"]')) {
    meta.remove();
  }
  window.localStorage.clear();
  window.sessionStorage.clear();
}

beforeEach(() => {
  resetDomAndStorage();
  installMatchMedia();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  resetDomAndStorage();
});

describe('@boundui/ui/theme-script', () => {
  it('pins the exact static SHA-256 CSP hash and mirrors store storage keys', () => {
    const hash = `sha256-${createHash('sha256').update(THEME_INIT_SCRIPT, 'utf8').digest('base64')}`;
    expect(hash).toBe(EXPECTED_SCRIPT_CSP_HASH);
    expect(THEME_INIT_SCRIPT).not.toContain('\n');
    expect(SCRIPT_THEME_KEY).toBe('bound-theme');
    expect(SCRIPT_CONTRAST_KEY).toBe('bound-contrast');
    expect(SCRIPT_DENSITY_KEY).toBe('bound-density');
    expect(SCRIPT_MOTION_KEY).toBe('bound-motion');
    expect(SCRIPT_THEME_KEY).toBe(THEME_STORAGE_KEY);
    expect(SCRIPT_CONTRAST_KEY).toBe(CONTRAST_STORAGE_KEY);
    expect(SCRIPT_DENSITY_KEY).toBe(DENSITY_STORAGE_KEY);
    expect(SCRIPT_MOTION_KEY).toBe(MOTION_STORAGE_KEY);
    expect(THEME_INIT_SCRIPT).toContain(SCRIPT_THEME_KEY);
    expect(THEME_INIT_SCRIPT).toContain(SCRIPT_CONTRAST_KEY);
    expect(THEME_INIT_SCRIPT).toContain(SCRIPT_DENSITY_KEY);
    expect(THEME_INIT_SCRIPT).toContain(SCRIPT_MOTION_KEY);
  });

  it.each([
    {
      savedTheme: 'light',
      savedContrast: 'standard',
      colorScheme: 'light',
      expectedHex: SAMPLE_METAS.light,
    },
    {
      savedTheme: 'dark',
      savedContrast: 'standard',
      colorScheme: 'dark',
      expectedHex: SAMPLE_METAS.dark,
    },
    {
      savedTheme: 'light',
      savedContrast: 'high',
      colorScheme: 'light',
      expectedHex: SAMPLE_METAS.lightContrast,
    },
    {
      savedTheme: 'dark',
      savedContrast: 'high',
      colorScheme: 'dark',
      expectedHex: SAMPLE_METAS.darkContrast,
    },
  ])(
    'applies saved theme "$savedTheme" + contrast "$savedContrast" and updates un-media-scoped theme-color metas',
    ({ savedTheme, savedContrast, colorScheme, expectedHex }) => {
      window.localStorage.setItem(THEME_STORAGE_KEY, savedTheme);
      window.localStorage.setItem(CONTRAST_STORAGE_KEY, savedContrast);
      const primary = addThemeColorMeta({ content: '#000000', ...SAMPLE_METAS });
      const secondary = addThemeColorMeta({ content: '#111111', ...SAMPLE_METAS });
      const mediaScoped = addThemeColorMeta({
        content: '#abcdef',
        ...SAMPLE_METAS,
        media: '(prefers-color-scheme: dark)',
      });

      runInitScript();

      expect(document.documentElement.dataset.js).toBe('1');
      expect(document.documentElement.dataset.theme).toBe(savedTheme);
      expect(document.documentElement.dataset.contrast).toBe(savedContrast);
      expect(document.documentElement.style.colorScheme).toBe(colorScheme);
      expect(primary.content).toBe(expectedHex);
      expect(secondary.content).toBe(expectedHex);
      expect(mediaScoped.content).toBe('#abcdef');
    },
  );

  it('applies saved compact density and ignores corrupt storage values', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'neon-invalid');
    window.localStorage.setItem(CONTRAST_STORAGE_KEY, 'ultra-invalid');
    window.localStorage.setItem(DENSITY_STORAGE_KEY, 'compact');

    runInitScript();

    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(document.documentElement.dataset.contrast).toBeUndefined();
    expect(document.documentElement.dataset.density).toBe('compact');
    expect(document.documentElement.style.colorScheme).toBe('light');

    resetDomAndStorage();
    window.localStorage.setItem(DENSITY_STORAGE_KEY, 'huge-invalid');
    runInitScript();
    expect(document.documentElement.dataset.density).toBeUndefined();
  });

  it('applies saved full or reduced motion and ignores none or corrupt storage values', () => {
    for (const saved of ['full', 'reduced'] as const) {
      resetDomAndStorage();
      window.localStorage.setItem(MOTION_STORAGE_KEY, saved);
      runInitScript();
      expect(document.documentElement.dataset.motion).toBe(saved);
    }

    for (const ignored of ['none', 'system', 'instant-invalid']) {
      resetDomAndStorage();
      window.localStorage.setItem(MOTION_STORAGE_KEY, ignored);
      runInitScript();
      expect(document.documentElement.dataset.motion).toBeUndefined();
    }
  });

  it('resolves all four OS preference combinations while leaving explicit attributes absent on system default', () => {
    const cases = [
      { dark: false, more: false, scheme: 'light', expectedHex: SAMPLE_METAS.light },
      { dark: true, more: false, scheme: 'dark', expectedHex: SAMPLE_METAS.dark },
      { dark: false, more: true, scheme: 'light', expectedHex: SAMPLE_METAS.lightContrast },
      { dark: true, more: true, scheme: 'dark', expectedHex: SAMPLE_METAS.darkContrast },
    ];
    for (const c of cases) {
      resetDomAndStorage();
      const meta = addThemeColorMeta({ content: '#000000', ...SAMPLE_METAS });
      installMatchMedia({ [DARK_QUERY]: c.dark, [MORE_CONTRAST_QUERY]: c.more });
      runInitScript();
      expect(document.documentElement.dataset.theme).toBeUndefined();
      expect(document.documentElement.dataset.contrast).toBeUndefined();
      expect(document.documentElement.style.colorScheme).toBe(c.scheme);
      expect(meta.content).toBe(c.expectedHex);
    }
  });

  it('survives blocked localStorage and falls back cleanly to OS defaults', () => {
    installMatchMedia({ [DARK_QUERY]: true, [MORE_CONTRAST_QUERY]: true });
    const meta = addThemeColorMeta({ content: SAMPLE_METAS.light, ...SAMPLE_METAS });
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Storage blocked', 'SecurityError');
    });

    expect(() => runInitScript()).not.toThrow();
    expect(document.documentElement.dataset.js).toBe('1');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(document.documentElement.dataset.contrast).toBeUndefined();
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(meta.content).toBe(SAMPLE_METAS.darkContrast);
  });
});

function ThemeProbe() {
  const preference = useThemePreference();
  const contrastPref = useContrastPreference();
  const scheme = useResolvedColorScheme();
  const contrast = useResolvedContrast();
  const resolved = useResolvedTheme();
  const density = useDensity();
  const motionPref = useMotionPreference();
  const motion = useResolvedMotion();
  return (
    <output data-testid="probe">
      {`${preference}|${contrastPref}|${scheme}|${contrast}|${resolved}|${density}|${motionPref}|${motion}`}
    </output>
  );
}

describe('@boundui/ui/theme store', () => {
  it('validates color scheme, contrast, density, and motion preferences', () => {
    expect(isColorScheme('light')).toBe(true);
    expect(isColorScheme('dark')).toBe(true);
    expect(isColorScheme('contrast')).toBe(false);
    expect(isColorScheme(null)).toBe(false);
    expect(isThemePreference('system')).toBe(true);
    expect(isThemePreference('light')).toBe(true);
    expect(isThemePreference('dark')).toBe(true);
    expect(isThemePreference('contrast')).toBe(false);
    expect(isThemePreference(null)).toBe(false);
    expect(isThemePreference(undefined)).toBe(false);
    expect(isThemePreference(42)).toBe(false);
    expect(isContrastMode('standard')).toBe(true);
    expect(isContrastMode('high')).toBe(true);
    expect(isContrastMode('aaa')).toBe(false);
    expect(isContrastMode(null)).toBe(false);
    expect(isContrastPreference('system')).toBe(true);
    expect(isContrastPreference('standard')).toBe(true);
    expect(isContrastPreference('high')).toBe(true);
    expect(isContrastPreference('more')).toBe(false);
    expect(isContrastPreference(null)).toBe(false);
    expect(isContrastPreference(undefined)).toBe(false);
    expect(isDensityMode('comfortable')).toBe(true);
    expect(isDensityMode('compact')).toBe(true);
    expect(isDensityMode('dense')).toBe(false);
    expect(isDensityMode(null)).toBe(false);
    expect(isMotionMode('full')).toBe(true);
    expect(isMotionMode('reduced')).toBe(true);
    expect(isMotionMode('none')).toBe(true);
    expect(isMotionMode('system')).toBe(false);
    expect(isMotionMode(null)).toBe(false);
    expect(isMotionPreference('system')).toBe(true);
    expect(isMotionPreference('full')).toBe(true);
    expect(isMotionPreference('reduced')).toBe(true);
    expect(isMotionPreference('none')).toBe(false);
    expect(isMotionPreference('fast')).toBe(false);
    expect(isMotionPreference(null)).toBe(false);
    expect(isMotionPreference(undefined)).toBe(false);
  });

  it('returns static server snapshots during SSR even when DOM state differs', () => {
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.dataset.contrast = 'high';
    document.documentElement.dataset.density = 'compact';
    document.documentElement.dataset.motion = 'reduced';
    const html = renderToString(<ThemeProbe />);
    expect(html).toContain('system|system|light|standard|light|comfortable|system|full');
  });

  it('updates DOM, storage, color-scheme, and theme-color metas independently across every axis', () => {
    const media = installMatchMedia({
      [DARK_QUERY]: false,
      [MORE_CONTRAST_QUERY]: false,
      [REDUCED_MOTION_QUERY]: false,
    });
    const metaA = addThemeColorMeta({ content: SAMPLE_METAS.light, ...SAMPLE_METAS });
    const metaB = addThemeColorMeta({ content: SAMPLE_METAS.light, ...SAMPLE_METAS });
    const mediaMeta = addThemeColorMeta({
      content: '#abcdef',
      ...SAMPLE_METAS,
      media: '(prefers-color-scheme: dark)',
    });

    render(<ThemeProbe />);
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'system|system|light|standard|light|comfortable|system|full',
    );

    act(() => setThemePreference('dark'));
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'dark|system|dark|standard|dark|comfortable|system|full',
    );
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(metaA.content).toBe(SAMPLE_METAS.dark);
    expect(metaB.content).toBe(SAMPLE_METAS.dark);
    expect(mediaMeta.content).toBe('#abcdef');

    act(() => setContrastPreference('high'));
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'dark|high|dark|high|dark-contrast|comfortable|system|full',
    );
    expect(document.documentElement.dataset.contrast).toBe('high');
    expect(window.localStorage.getItem(CONTRAST_STORAGE_KEY)).toBe('high');
    expect(metaA.content).toBe(SAMPLE_METAS.darkContrast);

    act(() => setThemePreference('light'));
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'light|high|light|high|light-contrast|comfortable|system|full',
    );
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(metaA.content).toBe(SAMPLE_METAS.lightContrast);

    act(() => setDensity('compact'));
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'light|high|light|high|light-contrast|compact|system|full',
    );
    expect(document.documentElement.dataset.density).toBe('compact');
    expect(window.localStorage.getItem(DENSITY_STORAGE_KEY)).toBe('compact');

    act(() => setMotionPreference('reduced'));
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'light|high|light|high|light-contrast|compact|reduced|reduced',
    );
    expect(document.documentElement.dataset.motion).toBe('reduced');
    expect(window.localStorage.getItem(MOTION_STORAGE_KEY)).toBe('reduced');

    act(() => setMotionPreference('full'));
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'light|high|light|high|light-contrast|compact|full|full',
    );
    expect(document.documentElement.dataset.motion).toBe('full');
    expect(window.localStorage.getItem(MOTION_STORAGE_KEY)).toBe('full');

    act(() => media.setMatch(DARK_QUERY, true));
    act(() => media.setMatch(MORE_CONTRAST_QUERY, true));
    act(() => media.setMatch(REDUCED_MOTION_QUERY, true));
    // Explicit data-motion="full" stays full even while OS prefers reduced motion.
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'light|high|light|high|light-contrast|compact|full|full',
    );

    act(() => resetThemePreference());
    act(() => resetContrastPreference());
    act(() => resetMotionPreference());
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'system|system|dark|high|dark-contrast|compact|system|reduced',
    );
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(document.documentElement.dataset.contrast).toBeUndefined();
    expect(document.documentElement.dataset.motion).toBeUndefined();
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(CONTRAST_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(MOTION_STORAGE_KEY)).toBeNull();
    expect(metaA.content).toBe(SAMPLE_METAS.darkContrast);

    act(() => media.setMatch(DARK_QUERY, false));
    act(() => media.setMatch(REDUCED_MOTION_QUERY, false));
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'system|system|light|high|light-contrast|compact|system|full',
    );
    expect(metaA.content).toBe(SAMPLE_METAS.lightContrast);
  });

  it('reports resolved motion "none" when a developer sets data-motion="none" on <html>', () => {
    document.documentElement.dataset.motion = 'none';
    render(<ThemeProbe />);
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'system|system|light|standard|light|comfortable|system|none',
    );
  });

  it('syncs streamed theme-color meta tags when the store first attaches', () => {
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.dataset.contrast = 'high';
    const streamed = addThemeColorMeta({ content: SAMPLE_METAS.light, ...SAMPLE_METAS });
    const mediaScoped = addThemeColorMeta({
      content: '#abcdef',
      ...SAMPLE_METAS,
      media: '(prefers-color-scheme: dark)',
    });

    render(<ThemeProbe />);

    expect(streamed.content).toBe(SAMPLE_METAS.darkContrast);
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(mediaScoped.content).toBe('#abcdef');
  });

  it('responds to localStorage storage events across all keys, resets on key === null, and ignores sessionStorage', () => {
    const meta = addThemeColorMeta({ content: SAMPLE_METAS.light, ...SAMPLE_METAS });
    render(<ThemeProbe />);
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'system|system|light|standard|light|comfortable|system|full',
    );

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: CONTRAST_STORAGE_KEY,
          newValue: 'high',
          storageArea: window.localStorage,
        }),
      );
    });
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'system|high|light|high|light-contrast|comfortable|system|full',
    );
    expect(meta.content).toBe(SAMPLE_METAS.lightContrast);

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: THEME_STORAGE_KEY,
          newValue: 'dark',
          storageArea: window.localStorage,
        }),
      );
    });
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'dark|high|dark|high|dark-contrast|comfortable|system|full',
    );
    expect(meta.content).toBe(SAMPLE_METAS.darkContrast);

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: DENSITY_STORAGE_KEY,
          newValue: 'compact',
          storageArea: window.localStorage,
        }),
      );
    });
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'dark|high|dark|high|dark-contrast|compact|system|full',
    );

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: MOTION_STORAGE_KEY,
          newValue: 'reduced',
          storageArea: window.localStorage,
        }),
      );
    });
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'dark|high|dark|high|dark-contrast|compact|reduced|reduced',
    );
    expect(document.documentElement.dataset.motion).toBe('reduced');

    // sessionStorage updates and sessionStorage.clear() must be ignored.
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: THEME_STORAGE_KEY,
          newValue: 'light',
          storageArea: window.sessionStorage,
        }),
      );
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: CONTRAST_STORAGE_KEY,
          newValue: 'standard',
          storageArea: window.sessionStorage,
        }),
      );
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: MOTION_STORAGE_KEY,
          newValue: 'full',
          storageArea: window.sessionStorage,
        }),
      );
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: null,
          storageArea: window.sessionStorage,
        }),
      );
    });
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'dark|high|dark|high|dark-contrast|compact|reduced|reduced',
    );

    // Non-stored motion values (such as developer-only "none") reset motion to system.
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: MOTION_STORAGE_KEY,
          newValue: 'none',
          storageArea: window.localStorage,
        }),
      );
    });
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'dark|high|dark|high|dark-contrast|compact|system|full',
    );
    expect(document.documentElement.dataset.motion).toBeUndefined();

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: MOTION_STORAGE_KEY,
          newValue: 'reduced',
          storageArea: window.localStorage,
        }),
      );
    });
    expect(document.documentElement.dataset.motion).toBe('reduced');

    // localStorage.clear() emits key === null and must reset theme, contrast, density, and motion.
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: null,
          storageArea: window.localStorage,
        }),
      );
    });
    expect(screen.getByTestId('probe')).toHaveTextContent(
      'system|system|light|standard|light|comfortable|system|full',
    );
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(document.documentElement.dataset.contrast).toBeUndefined();
    expect(document.documentElement.dataset.density).toBe('comfortable');
    expect(document.documentElement.dataset.motion).toBeUndefined();
    expect(meta.content).toBe(SAMPLE_METAS.light);
  });

  it('shares a single runtime store instance across dist/index.js and dist/theme.js', async () => {
    const [distIndex, distTheme, distScript] = await Promise.all([
      import('../dist/index.js'),
      import('../dist/theme.js'),
      import('../dist/theme-script.js'),
    ]);

    expect(distScript.THEME_INIT_SCRIPT).toBe(THEME_INIT_SCRIPT);
    expect(distScript.MOTION_STORAGE_KEY).toBe(MOTION_STORAGE_KEY);
    expect(distIndex.setThemePreference).toBe(distTheme.setThemePreference);
    expect(distIndex.setContrastPreference).toBe(distTheme.setContrastPreference);
    expect(distIndex.setMotionPreference).toBe(distTheme.setMotionPreference);
    expect(distIndex.useResolvedTheme).toBe(distTheme.useResolvedTheme);
    expect(distIndex.useResolvedMotion).toBe(distTheme.useResolvedMotion);

    function CrossEntryProbe() {
      const resolved = distTheme.useResolvedTheme();
      const density = distIndex.useDensity();
      const motion = distIndex.useResolvedMotion();
      return <output data-testid="cross-entry">{`${resolved}|${density}|${motion}`}</output>;
    }

    render(<CrossEntryProbe />);
    expect(screen.getByTestId('cross-entry')).toHaveTextContent('light|comfortable|full');

    act(() => distIndex.setThemePreference('dark'));
    expect(screen.getByTestId('cross-entry')).toHaveTextContent('dark|comfortable|full');

    act(() => distTheme.setContrastPreference('high'));
    expect(screen.getByTestId('cross-entry')).toHaveTextContent('dark-contrast|comfortable|full');

    act(() => distTheme.setDensity('compact'));
    expect(screen.getByTestId('cross-entry')).toHaveTextContent('dark-contrast|compact|full');

    act(() => distTheme.setMotionPreference('reduced'));
    expect(screen.getByTestId('cross-entry')).toHaveTextContent('dark-contrast|compact|reduced');

    act(() => distTheme.resetThemePreference());
    act(() => distIndex.resetContrastPreference());
    act(() => distIndex.resetMotionPreference());
    expect(screen.getByTestId('cross-entry')).toHaveTextContent('light|compact|full');
  });

  it('forwards ThemeProvider motion to both wrapper and sibling portal host across all motion modes', async () => {
    for (const mode of ['full', 'reduced', 'none'] as const) {
      cleanup();
      render(
        <ThemeProvider motion={mode}>
          <Dialog title={`Motion ${mode}`} defaultOpen>
            Body
          </Dialog>
        </ThemeProvider>,
      );

      const dialog = await screen.findByRole('dialog', { name: `Motion ${mode}` });
      const host = document.querySelector('[data-bound-portal-host]');
      expect(host).toHaveAttribute('data-motion', mode);
      expect(host?.contains(dialog)).toBe(true);

      const wrapper = host?.previousElementSibling;
      expect(wrapper).toHaveAttribute('data-motion', mode);
      expect(wrapper?.contains(host ?? null)).toBe(false);
    }
  });
});
