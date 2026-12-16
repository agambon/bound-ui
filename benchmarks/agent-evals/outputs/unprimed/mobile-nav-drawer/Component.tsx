import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import styles from "./Component.module.css";

type NavItem = { id: string; label: string; badge?: number; icon: string };

const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Overview", icon: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { id: "alerts", label: "Alerts", badge: 3, icon: "M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6zm-2 16a2 2 0 0 0 4 0" },
  { id: "billing", label: "Billing", icon: "M3 6h18v12H3zM3 10h18M7 15h4" },
  { id: "audit", label: "Audit Log", icon: "M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3" },
  { id: "settings", label: "Settings", icon: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm8 3l2-1-2-4-2 .5-1.5-1.5L17 4l-4-2-1 2h-2L9 2 5 4l.5 2L4 7.5 2 7l-2 4 2 1v2l-2 1 2 4 2-.5L5.5 20 5 22l4 2 1-2h2l1 2 4-2-.5-2 1.5-1.5 2 .5 2-4-2-1z" },
];

const ACCOUNT_ITEMS = ["Profile", "Security"] as const;

type Location = { section: string; label: string; navId?: string };

const STATS: Record<string, { label: string; value: string }[]> = {
  overview: [
    { label: "Requests (24h)", value: "1,284,390" },
    { label: "p95 latency", value: "182 ms" },
    { label: "Spend (MTD)", value: "$4,218.50" },
  ],
  alerts: [
    { label: "Open alerts", value: "3" },
    { label: "Acknowledged", value: "12" },
    { label: "Mean time to resolve", value: "27 min" },
  ],
  billing: [
    { label: "Current invoice", value: "$4,218.50" },
    { label: "Credits", value: "$250.00" },
    { label: "Seats", value: "24" },
  ],
  audit: [
    { label: "Events (7d)", value: "9,402" },
    { label: "Admin actions", value: "86" },
    { label: "Failed sign-ins", value: "5" },
  ],
  settings: [
    { label: "Members", value: "24" },
    { label: "API keys", value: "7" },
    { label: "Webhooks", value: "4" },
  ],
};

function Icon({ d }: { d: string }) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default function Component() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [loc, setLoc] = useState<Location>({ section: "Workspace", label: "Overview", navId: "overview" });

  const uid = useId();
  const drawerTitleId = `${uid}-drawer-title`;
  const drawerId = `${uid}-drawer`;
  const menuId = `${uid}-menu`;

  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const accountWrapRef = useRef<HTMLDivElement>(null);
  const menuItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const signInRef = useRef<HTMLButtonElement>(null);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    menuBtnRef.current?.focus();
  }, []);

  const closeMenu = useCallback((returnFocus: boolean) => {
    setMenuOpen(false);
    if (returnFocus) accountBtnRef.current?.focus();
  }, []);

  // Drawer: focus management, scroll lock, Escape
  useEffect(() => {
    if (!drawerOpen) return;
    closeBtnRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDrawer();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen, closeDrawer]);

  // Account menu: outside click, focus first item
  useEffect(() => {
    if (!menuOpen) return;
    menuItemRefs.current[0]?.focus();
    const onPointer = (e: PointerEvent) => {
      if (accountWrapRef.current && !accountWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [menuOpen]);

  useEffect(() => {
    if (signedOut) signInRef.current?.focus();
  }, [signedOut]);

  const trapTab = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab" || !drawerRef.current) return;
    const focusables = drawerRef.current.querySelectorAll<HTMLElement>("button, a[href]");
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = menuItemRefs.current.filter(Boolean) as HTMLButtonElement[];
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = -1;
    if (e.key === "ArrowDown") next = (idx + 1) % items.length;
    else if (e.key === "ArrowUp") next = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    else if (e.key === "Escape") {
      e.preventDefault();
      closeMenu(true);
      return;
    } else if (e.key === "Tab") {
      setMenuOpen(false);
      return;
    }
    if (next >= 0) {
      e.preventDefault();
      items[next]?.focus();
    }
  };

  const onTriggerKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" && !menuOpen) {
      e.preventDefault();
      setMenuOpen(true);
    } else if (e.key === "Escape" && menuOpen) {
      closeMenu(true);
    }
  };

  const goNav = (item: NavItem) => {
    setLoc({ section: "Workspace", label: item.label, navId: item.id });
    setSignedOut(false);
    setDrawerOpen(false);
    menuBtnRef.current?.focus();
  };

  const goAccount = (label: string) => {
    setLoc({ section: "Account", label });
    setSignedOut(false);
    closeMenu(true);
  };

  const signOut = () => {
    setMenuOpen(false);
    setSignedOut(true);
  };

  const stats = loc.navId ? STATS[loc.navId] : undefined;

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <button
          ref={menuBtnRef}
          type="button"
          className={styles.iconBtn}
          aria-label="Open navigation menu"
          aria-expanded={drawerOpen}
          aria-controls={drawerId}
          aria-haspopup="dialog"
          onClick={() => setDrawerOpen(true)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>

        <div className={styles.titleBlock}>
          <h1 className={styles.title}>Acme Workspace</h1>
          <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
            <ol className={styles.crumbList}>
              <li className={styles.crumb}>
                <span className={styles.crumbText}>Acme</span>
              </li>
              <li className={styles.crumb}>
                <span className={styles.sep} aria-hidden="true">/</span>
                <span className={styles.crumbText}>{loc.section}</span>
              </li>
              <li className={styles.crumb}>
                <span className={styles.sep} aria-hidden="true">/</span>
                <span className={`${styles.crumbText} ${styles.crumbCurrent}`} aria-current="page">
                  {loc.label}
                </span>
              </li>
            </ol>
          </nav>
        </div>

        <div className={styles.account} ref={accountWrapRef}>
          <button
            ref={accountBtnRef}
            type="button"
            className={styles.accountBtn}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label="Account menu"
            onClick={() => setMenuOpen((o) => !o)}
            onKeyDown={onTriggerKey}
          >
            <span className={styles.avatar} aria-hidden="true">AJ</span>
            <svg className={styles.chevron} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
          {menuOpen && (
            <div id={menuId} role="menu" aria-label="Account" className={styles.menu} onKeyDown={onMenuKey}>
              {ACCOUNT_ITEMS.map((label, i) => (
                <button
                  key={label}
                  ref={(el) => { menuItemRefs.current[i] = el; }}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={styles.menuItem}
                  onClick={() => goAccount(label)}
                >
                  {label}
                </button>
              ))}
              <div className={styles.menuDivider} role="separator" />
              <button
                ref={(el) => { menuItemRefs.current[ACCOUNT_ITEMS.length] = el; }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={`${styles.menuItem} ${styles.menuDanger}`}
                onClick={signOut}
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>

      <div
        className={`${styles.backdrop} ${drawerOpen ? styles.backdropOpen : ""}`}
        onClick={closeDrawer}
        aria-hidden="true"
      />

      <div
        id={drawerId}
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={drawerTitleId}
        className={`${styles.drawer} ${drawerOpen ? styles.drawerOpen : ""}`}
        inert={!drawerOpen}
        onKeyDown={trapTab}
      >
        <div className={styles.drawerHead}>
          <h2 id={drawerTitleId} className={styles.drawerTitle}>Navigation</h2>
          <button ref={closeBtnRef} type="button" className={styles.iconBtn} aria-label="Close navigation menu" onClick={closeDrawer}>
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <nav aria-label="Primary">
          <ul className={styles.navList}>
            {NAV_ITEMS.map((item) => {
              const active = loc.navId === item.id;
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className={`${styles.navLink} ${active ? styles.navActive : ""}`}
                    aria-current={active ? "page" : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      goNav(item);
                    }}
                  >
                    <Icon d={item.icon} />
                    <span className={styles.navLabel}>{item.label}</span>
                    {item.badge ? (
                      <span className={`${styles.badge} ${styles.badgeDanger}`}>
                        {item.badge}
                        <span className={styles.srOnly}> unread</span>
                      </span>
                    ) : null}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <main className={styles.main}>
        {signedOut ? (
          <section className={styles.card} aria-live="polite">
            <h2 className={styles.cardTitle}>You have been signed out</h2>
            <p className={styles.muted}>Your session has ended on this device.</p>
            <button ref={signInRef} type="button" className={styles.primaryBtn} onClick={() => setSignedOut(false)}>
              Sign back in
            </button>
          </section>
        ) : (
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>{loc.label}</h2>
            {stats ? (
              <dl className={styles.stats}>
                {stats.map((s) => (
                  <div key={s.label} className={styles.stat}>
                    <dt className={styles.statLabel}>{s.label}</dt>
                    <dd className={styles.statValue}>{s.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className={styles.muted}>Manage your {loc.label.toLowerCase()} preferences for this workspace.</p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
