import { useCallback, useEffect, useState } from 'react';
import { Badge, Link, ThemeProvider, ToastProvider, type BoundLinkRenderProps } from '@boundui/ui';
import {
  LINT_RULE_IDS,
  type ColorScheme,
  type ContrastMode,
  type DensityMode,
  type Direction,
  type MotionMode,
} from '@boundui/contracts/literals';
import { InvoicesView } from './pages/InvoicesView';
import { OverviewView } from './pages/OverviewView';
import { ScheduleSettingsView } from './pages/ScheduleSettingsView';
import { TeamComplianceView } from './pages/TeamComplianceView';
import styles from './styles/app.module.css';

type RoutePath = '/' | '/invoices' | '/team' | '/settings';

const NAV_ITEMS: readonly { readonly href: RoutePath; readonly label: string }[] = [
  { href: '/', label: 'Overview' },
  { href: '/invoices', label: 'Invoices' },
  { href: '/team', label: 'Team & Compliance' },
  { href: '/settings', label: 'Schedule & settings' },
];

function readRouteFromHash(): RoutePath {
  if (typeof window === 'undefined') return '/';
  const raw = window.location.hash.replace(/^#/, '') || '/';
  if (raw === '/invoices' || raw === '/team' || raw === '/settings') return raw;
  return '/';
}

export function App() {
  const [route, setRoute] = useState<RoutePath>(readRouteFromHash);
  const [scheme, setScheme] = useState<ColorScheme>('light');
  const [contrast, setContrast] = useState<ContrastMode>('standard');
  const [density, setDensity] = useState<DensityMode>('comfortable');
  const [dir, setDir] = useState<Direction>('ltr');
  const [motion, setMotion] = useState<MotionMode>('full');

  useEffect(() => {
    const onHashChange = () => setRoute(readRouteFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const RouterLink = useCallback(
    ({ href, children, ...rest }: BoundLinkRenderProps) => (
      // eslint-disable-next-line bound/no-raw-html-controls -- RouterLink is the ThemeProvider linkComponent adapter rendered by <Link>.
      <a
        href={`#${href}`}
        {...rest}
        onClick={(event) => {
          event.preventDefault();
          const target =
            href === '/invoices' || href === '/team' || href === '/settings' ? href : '/';
          window.location.hash = target;
          setRoute(target);
        }}
      >
        {children}
      </a>
    ),
    [],
  );

  return (
    <ThemeProvider
      theme={scheme}
      contrast={contrast}
      density={density}
      dir={dir}
      motion={motion}
      linkComponent={RouterLink}
    >
      <ToastProvider>
        <div className={styles.shell}>
          <aside className={styles.rail} aria-label="Workspace navigation">
            <div className={styles.brand}>
              <p className={styles.brandTitle}>Northstar Billing</p>
              <p className={styles.brandSub}>Workspace billing</p>
            </div>
            <nav aria-label="Primary">
              <ul className={styles.navList}>
                {NAV_ITEMS.map((item) => {
                  const active = route === item.href;
                  return (
                    <li
                      key={item.href}
                      className={styles.navItem}
                      data-active={active ? 'true' : undefined}
                    >
                      <Link href={item.href} variant="subtle">
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className={styles.railFooter}>
              <Badge tone="success">{`${LINT_RULE_IDS.length} lint rules active`}</Badge>
            </div>
          </aside>

          <main className={styles.main}>
            {route === '/' ? <OverviewView /> : null}
            {route === '/invoices' ? <InvoicesView /> : null}
            {route === '/team' ? <TeamComplianceView /> : null}
            {route === '/settings' ? (
              <ScheduleSettingsView
                scheme={scheme}
                contrast={contrast}
                density={density}
                dir={dir}
                motion={motion}
                onSchemeChange={setScheme}
                onContrastChange={setContrast}
                onDensityChange={setDensity}
                onDirChange={setDir}
                onMotionChange={setMotion}
              />
            ) : null}
          </main>
        </div>
      </ToastProvider>
    </ThemeProvider>
  );
}
