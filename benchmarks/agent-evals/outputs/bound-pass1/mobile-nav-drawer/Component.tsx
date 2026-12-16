import { useEffect, useState } from 'react';
import { Breadcrumbs, Drawer, IconButton, Link, Menu, useToast } from '@bound/ui';
import styles from './Component.module.css';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'billing', label: 'Billing' },
  { id: 'audit-log', label: 'Audit Log' },
  { id: 'settings', label: 'Settings' },
] as const;

type NavId = (typeof NAV_ITEMS)[number]['id'];

function isNavId(value: string): value is NavId {
  return NAV_ITEMS.some((item) => item.id === value);
}

function MenuIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
  );
}

export default function Component() {
  const { toast } = useToast();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [current, setCurrent] = useState<NavId>('overview');

  useEffect(() => {
    function onHashChange() {
      const id = window.location.hash.replace('#', '');
      if (isNavId(id)) {
        setCurrent(id);
        setDrawerOpen(false);
      }
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const currentLabel = NAV_ITEMS.find((item) => item.id === current)?.label ?? 'Overview';

  const accountItems = [
    {
      id: 'profile',
      label: 'Profile',
      onSelect: () => toast({ title: 'Profile opened' }),
    },
    {
      id: 'security',
      label: 'Security',
      onSelect: () => toast({ title: 'Security settings opened' }),
    },
    {
      id: 'sign-out',
      label: 'Sign out',
      tone: 'danger' as const,
      separatorBefore: true,
      onSelect: () => toast({ title: 'Signed out' }),
    },
  ];

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.topRow}>
          <IconButton
            label="Open navigation menu"
            icon={<MenuIcon />}
            onClick={() => setDrawerOpen(true)}
          />
          <h1 className={styles.title}>Acme Workspace</h1>
          <Menu
            trigger={<UserIcon />}
            triggerIconOnly
            triggerLabel="Account menu"
            triggerVariant="ghost"
            align="end"
            items={accountItems}
          />
        </div>
        <div className={styles.crumbs}>
          <Breadcrumbs
            label="Breadcrumb"
            items={[
              { label: 'Acme', href: '#overview' },
              { label: 'Workspace', href: '#overview' },
              { label: currentLabel },
            ]}
          />
        </div>
      </header>

      <Drawer
        title="Navigation"
        description="Jump to a section of the workspace."
        side="start"
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      >
        <nav aria-label="Primary">
          <ul className={styles.navList}>
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <Link
                  href={`#${item.id}`}
                  variant="subtle"
                  ariaCurrent={item.id === current ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Drawer>

      <main className={styles.main}>
        <h2 className={styles.pageTitle}>{currentLabel}</h2>
        <p>Use the menu button to switch sections.</p>
      </main>
    </div>
  );
}
