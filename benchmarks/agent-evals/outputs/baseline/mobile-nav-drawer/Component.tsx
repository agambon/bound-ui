import { useCallback, useEffect, useId, useRef, useState } from "react";
import styles from "./Component.module.css";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", href: "#overview" },
  { id: "alerts", label: "Alerts", href: "#alerts" },
  { id: "billing", label: "Billing", href: "#billing" },
  { id: "audit", label: "Audit Log", href: "#audit" },
  { id: "settings", label: "Settings", href: "#settings" },
] as const;

type NavId = (typeof NAV_ITEMS)[number]["id"];

const ACCOUNT_ITEMS = ["Profile", "Security", "Sign out"] as const;

function MenuIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
    </svg>
  );
}

export default function Component() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState<NavId>("overview");
  const [signedIn, setSignedIn] = useState(true);
  const [status, setStatus] = useState("");

  const drawerTitleId = useId();
  const menuId = useId();
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const accountWrapRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const activeLabel = NAV_ITEMS.find((n) => n.id === active)?.label ?? "";

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    menuBtnRef.current?.focus();
  }, []);

  // Drawer: Escape, focus trap, initial focus, scroll lock
  useEffect(() => {
    if (!drawerOpen) return;
    closeBtnRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDrawer();
        return;
      }
      if (e.key === "Tab" && drawerRef.current) {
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
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [drawerOpen, closeDrawer]);

  // Account menu: outside click + Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (accountWrapRef.current && !accountWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        accountBtnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen) itemRefs.current[0]?.focus();
  }, [menuOpen]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    const items = itemRefs.current.filter(Boolean) as HTMLButtonElement[];
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === "Tab") {
      setMenuOpen(false);
    }
  };

  const onAccountAction = (label: string) => {
    setMenuOpen(false);
    accountBtnRef.current?.focus();
    if (label === "Sign out") {
      setSignedIn(false);
      setStatus("You have been signed out.");
    } else {
      setStatus(`Opened ${label}.`);
    }
  };

  const onNavigate = (e: React.MouseEvent, id: NavId) => {
    e.preventDefault();
    setActive(id);
    setDrawerOpen(false);
    menuBtnRef.current?.focus();
  };

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <button
          ref={menuBtnRef}
          type="button"
          className={styles.iconButton}
          aria-label="Open navigation menu"
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
        >
          <MenuIcon />
        </button>

        <div className={styles.titleBlock}>
          <h1 className={styles.title}>Acme Workspace</h1>
          <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
            <ol className={styles.crumbList}>
              <li className={styles.crumb}>
                <a href="#home" className={styles.crumbLink} onClick={(e) => { e.preventDefault(); setActive("overview"); }}>
                  Home
                </a>
              </li>
              <li className={styles.crumb} aria-hidden="true">
                <span className={styles.sep}>/</span>
              </li>
              <li className={styles.crumb}>
                <span className={styles.crumbCurrent} aria-current="page">
                  {activeLabel}
                </span>
              </li>
            </ol>
          </nav>
        </div>

        <div className={styles.account} ref={accountWrapRef}>
          <button
            ref={accountBtnRef}
            type="button"
            className={styles.accountButton}
            aria-label="Account menu"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen((v) => !v)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" && !menuOpen) {
                e.preventDefault();
                setMenuOpen(true);
              }
            }}
          >
            <span className={styles.avatar}>
              <UserIcon />
            </span>
            <span className={styles.chevron}>
              <ChevronIcon />
            </span>
          </button>
          {menuOpen && (
            <ul id={menuId} role="menu" aria-label="Account" className={styles.menu} onKeyDown={onMenuKey}>
              {ACCOUNT_ITEMS.map((label, i) => (
                <li key={label} role="none">
                  <button
                    ref={(el) => {
                      itemRefs.current[i] = el;
                    }}
                    type="button"
                    role="menuitem"
                    className={label === "Sign out" ? `${styles.menuItem} ${styles.menuItemDanger}` : styles.menuItem}
                    onClick={() => onAccountAction(label)}
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>

      <main className={styles.main}>
        <h2 className={styles.pageTitle}>{signedIn ? activeLabel : "Signed out"}</h2>
        <p className={styles.pageText}>
          {signedIn
            ? `You are viewing ${activeLabel}. Use the menu button to switch sections.`
            : "Your session has ended."}
        </p>
        {!signedIn && (
          <button type="button" className={styles.primaryButton} onClick={() => { setSignedIn(true); setStatus("Signed back in."); }}>
            Sign back in
          </button>
        )}
        <p className={styles.status} role="status" aria-live="polite">
          {status}
        </p>
      </main>

      {drawerOpen && (
        <div className={styles.overlay}>
          <button type="button" className={styles.scrim} aria-label="Close navigation menu" tabIndex={-1} onClick={closeDrawer} />
          <div
            ref={drawerRef}
            className={styles.drawer}
            role="dialog"
            aria-modal="true"
            aria-labelledby={drawerTitleId}
          >
            <div className={styles.drawerHeader}>
              <h2 id={drawerTitleId} className={styles.drawerTitle}>
                Navigation
              </h2>
              <button ref={closeBtnRef} type="button" className={styles.iconButton} aria-label="Close navigation menu" onClick={closeDrawer}>
                <CloseIcon />
              </button>
            </div>
            <nav aria-label="Primary">
              <ul className={styles.navList}>
                {NAV_ITEMS.map((item) => (
                  <li key={item.id}>
                    <a
                      href={item.href}
                      className={item.id === active ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink}
                      aria-current={item.id === active ? "page" : undefined}
                      onClick={(e) => onNavigate(e, item.id)}
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
