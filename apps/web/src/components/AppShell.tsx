import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Button,
  CommandPalette,
  Drawer,
  IconButton,
  Switch,
  ThemeProvider,
  ToastProvider,
  ToggleGroup,
  type CommandItem,
} from '@boundui/ui';
import {
  isThemePreference,
  setContrastPreference,
  setDensity,
  setThemePreference,
  useResolvedColorScheme,
  useResolvedContrast,
} from '@boundui/ui/theme';
import {
  COLOR_SCHEMES,
  THEME_META,
  THEME_PREFERENCES,
  type ColorScheme,
} from '@boundui/contracts/literals';
import type { IconName } from '../lib/icon-names';
import {
  NAV_GROUP_LABELS,
  NAV_GROUP_ORDER,
  NAV_ROUTES,
  OVERVIEW_ROUTE,
  type NavRoute,
  type ShellData,
} from '../lib/shell';
import { BrandMark } from './BrandMark';
import { Icon, IconProvider } from './Icon';
import { SiteFooter } from './SiteFooter';
import styles from './AppShell.module.css';

const SCHEME_OPTIONS = COLOR_SCHEMES.map((value) => ({
  value,
  label: THEME_META[value].label,
}));

const SCHEME_ICONS: Readonly<Record<ColorScheme, IconName>> = {
  light: 'sun',
  dark: 'moon',
};

const OPEN_DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"]';

function isApplePlatform(): boolean {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform ?? navigator.platform;
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/**
 * Cmd+K on Apple platforms and Ctrl+K elsewhere. Ctrl+K on a Mac stays the text field kill-line
 * command. The physical `KeyK` code is a fallback only for non Latin layouts, whose key there
 * produces no ASCII letter; on Dvorak or Colemak that key types another letter, which must not open
 * the palette.
 */
function isPaletteShortcut(event: KeyboardEvent, apple: boolean): boolean {
  const modifier = apple ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  const isAsciiLetter = /^[a-z]$/i.test(event.key);
  return (
    modifier &&
    !event.altKey &&
    !event.shiftKey &&
    !event.repeat &&
    !event.isComposing &&
    !event.defaultPrevented &&
    (event.key.toLowerCase() === 'k' || (!isAsciiLetter && event.code === 'KeyK'))
  );
}

function navigate(href: string): void {
  window.location.assign(href);
}

export interface AppShellProps {
  shell: ShellData;
  /** Lets the token workbench handle token commands in place instead of navigating. */
  onTokenCommand?: ((name: string) => void) | undefined;
  children: ReactNode;
}

export function AppShell({ shell, onTokenCommand, children }: AppShellProps) {
  return (
    <IconProvider icons={shell.icons}>
      <ThemeProvider>
        <ToastProvider>
          <ShellChrome shell={shell} onTokenCommand={onTokenCommand}>
            {children}
          </ShellChrome>
        </ToastProvider>
      </ThemeProvider>
    </IconProvider>
  );
}

function ShellCommandPalette({
  shell,
  onTokenCommand,
  open,
  onOpenChange,
}: {
  shell: ShellData;
  onTokenCommand?: ((name: string) => void) | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const commands = useMemo<CommandItem[]>(() => {
    const pages = [
      OVERVIEW_ROUTE,
      ...NAV_ROUTES,
      { key: 'privacy', href: '/privacy/', label: 'Privacy' },
    ];
    return [
      ...pages.map((page) => ({
        id: `page-${page.key}`,
        group: 'Pages',
        label: page.label,
        hint: page.href,
        onSelect: () => navigate(page.href),
      })),
      ...shell.commands.components.map((component) => ({
        id: `component-${component.id}`,
        group: 'Components',
        label: component.name,
        hint: `/components/${component.id}/`,
        onSelect: () => navigate(`/components/${component.id}/`),
      })),
      ...shell.commands.tokens.map((token) => ({
        id: `token-${token}`,
        group: 'Semantic tokens',
        label: token,
        onSelect: () =>
          onTokenCommand
            ? onTokenCommand(token)
            : navigate(`/tokens/?token=${encodeURIComponent(token)}`),
      })),
      ...THEME_PREFERENCES.map((preference) => ({
        id: `theme-${preference}`,
        group: 'Preferences',
        label:
          preference === 'system'
            ? 'Follow system color scheme'
            : `Use ${THEME_META[preference].sentenceName} theme`,
        onSelect: () => setThemePreference(preference),
      })),
      ...(['system', 'high', 'standard'] as const).map((preference) => ({
        id: `contrast-${preference}`,
        group: 'Preferences',
        label:
          preference === 'system'
            ? 'Follow system contrast'
            : preference === 'high'
              ? 'Turn on high contrast'
              : 'Turn off high contrast',
        onSelect: () => setContrastPreference(preference),
      })),
      {
        id: 'density-comfortable',
        group: 'Preferences',
        label: 'Use comfortable density',
        onSelect: () => setDensity('comfortable'),
      },
      {
        id: 'density-compact',
        group: 'Preferences',
        label: 'Use compact density',
        onSelect: () => setDensity('compact'),
      },
    ];
  }, [shell.commands, onTokenCommand]);

  return (
    <CommandPalette
      open={open}
      onOpenChange={onOpenChange}
      items={commands}
      placeholder="Jump to a page, component, or token"
    />
  );
}

function ShellChrome({ shell, onTokenCommand, children }: AppShellProps) {
  const resolvedScheme = useResolvedColorScheme();
  const resolvedContrast = useResolvedContrast();
  const [hydrated, setHydrated] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteMounted, setPaletteMounted] = useState(false);
  const paletteOpenRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shortcut, setShortcut] = useState('Ctrl K');

  const handlePaletteOpenChange = useCallback((next: boolean) => {
    paletteOpenRef.current = next;
    if (next) setPaletteMounted(true);
    setPaletteOpen(next);
  }, []);

  useEffect(() => {
    const apple = isApplePlatform();
    if (apple) setShortcut('⌘K');
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isPaletteShortcut(event, apple)) return;
      // The palette toggles itself closed, but never opens on top of another dialog.
      if (!paletteOpenRef.current && document.querySelector(OPEN_DIALOG_SELECTOR)) return;
      event.preventDefault();
      handlePaletteOpenChange(!paletteOpenRef.current);
    };
    window.addEventListener('keydown', onKeyDown);
    // Astro drops the island's `ssr` attribute when hydration starts, before React runs passive
    // effects, so this flag is the only signal that the palette shortcut is actually listening.
    const root = document.documentElement;
    root.dataset.shellReady = 'true';
    setHydrated(true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      delete root.dataset.shellReady;
    };
  }, [handlePaletteOpenChange]);

  const onSchemeChange = (value: string) => {
    if (isThemePreference(value)) setThemePreference(value);
  };
  const isHighContrast = resolvedContrast === 'high';
  const toggleHighContrast = () => setContrastPreference(isHighContrast ? 'standard' : 'high');
  const nextScheme: ColorScheme = resolvedScheme === 'dark' ? 'light' : 'dark';
  const schemeToggleLabel = `Color scheme: ${resolvedScheme}. Switch to ${nextScheme}`;
  const drawerGroups = useMemo<
    readonly { id: string; label: string; routes: readonly NavRoute[] }[]
  >(() => {
    const all = [OVERVIEW_ROUTE, ...NAV_ROUTES];
    return NAV_GROUP_ORDER.map((group) => ({
      id: group,
      label: NAV_GROUP_LABELS[group],
      routes: all.filter((route) => route.group === group),
    }));
  }, []);

  return (
    <>
      <a className={styles.skip} href="#main">
        Skip to content
      </a>
      <header className={styles.topbar}>
        <div className={styles.bar}>
          <div className={styles.start}>
            <a
              className={styles.brand}
              href="/"
              aria-current={shell.route === 'overview' ? 'page' : undefined}
            >
              <BrandMark className={styles.mark} />
              {shell.brand}
            </a>
            <nav className={styles.nav} aria-label="Primary">
              <ul className={styles.navList}>
                {NAV_ROUTES.map((route) => (
                  <li key={route.key}>
                    <a
                      className={styles.navLink}
                      href={route.href}
                      aria-current={route.key === shell.route ? 'page' : undefined}
                    >
                      {route.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
          <div className={styles.end}>
            <div className={styles.desktopControls}>
              <Button variant="ghost" size="sm" onClick={() => handlePaletteOpenChange(true)}>
                <Icon name="search" />
                <span className="visually-hidden">Search commands</span>
                <kbd className={styles.kbd}>{shortcut}</kbd>
              </Button>
              <span className={styles.controlDivider} aria-hidden="true" />
              <a
                className={styles.iconLink}
                href={shell.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="GitHub repository"
                aria-label="GitHub repository (opens in a new tab)"
              >
                <Icon name="github" />
              </a>
              <span title={`Switch to ${nextScheme} theme`}>
                <IconButton
                  variant="ghost"
                  size="sm"
                  label={schemeToggleLabel}
                  icon={<Icon name={SCHEME_ICONS[resolvedScheme]} />}
                  onClick={() => setThemePreference(nextScheme)}
                />
              </span>
              <span title={hydrated && isHighContrast ? 'High contrast on' : 'High contrast'}>
                <IconButton
                  variant="ghost"
                  size="sm"
                  label="High contrast"
                  ariaPressed={hydrated ? isHighContrast : false}
                  icon={<Icon name="contrast" />}
                  onClick={toggleHighContrast}
                />
              </span>
            </div>
            <div className={styles.mobileControls}>
              <IconButton
                size="lg"
                label={schemeToggleLabel}
                icon={<Icon name={SCHEME_ICONS[resolvedScheme]} />}
                onClick={() => setThemePreference(nextScheme)}
              />
              <IconButton
                size="lg"
                label="Search commands"
                icon={<Icon name="search" />}
                onClick={() => handlePaletteOpenChange(true)}
              />
              <Button size="lg" onClick={() => setMenuOpen(true)}>
                <Icon name="menu" />
                Menu
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className={styles.main}>
        {children}
      </main>

      <SiteFooter shell={shell} />

      <Drawer open={menuOpen} onOpenChange={setMenuOpen} title="Menu">
        <nav className={styles.drawerSections} aria-label="Primary">
          {drawerGroups.map((group) => (
            <div key={group.id} className={styles.drawerGroup}>
              <p className={styles.drawerGroupLabel}>{group.label}</p>
              <ul className={styles.drawerNav}>
                {group.routes.map((route) => (
                  <li key={route.key}>
                    <a
                      className={styles.drawerLink}
                      href={route.href}
                      aria-current={route.key === shell.route ? 'page' : undefined}
                    >
                      <Icon name={route.icon} />
                      {route.label}
                    </a>
                  </li>
                ))}
                {group.id === 'reference' ? (
                  <li>
                    <a
                      className={styles.drawerLink}
                      href={shell.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Icon name="github" />
                      GitHub
                      <span className="visually-hidden"> (opens in a new tab)</span>
                    </a>
                  </li>
                ) : null}
              </ul>
            </div>
          ))}
        </nav>
        <div className={styles.drawerPrefs}>
          <div className={styles.pref}>
            <p className={styles.prefLabel}>Color scheme</p>
            <ToggleGroup
              label="Color scheme"
              options={SCHEME_OPTIONS}
              value={hydrated ? resolvedScheme : null}
              onValueChange={onSchemeChange}
            />
          </div>
          <div className={styles.prefFull}>
            <Switch
              label="High contrast"
              layout="row"
              checked={hydrated ? isHighContrast : false}
              onCheckedChange={(checked) => setContrastPreference(checked ? 'high' : 'standard')}
            />
          </div>
        </div>
      </Drawer>

      {paletteMounted ? (
        <ShellCommandPalette
          shell={shell}
          onTokenCommand={onTokenCommand}
          open={paletteOpen}
          onOpenChange={handlePaletteOpenChange}
        />
      ) : null}
    </>
  );
}
