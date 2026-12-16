import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./Component.module.css";

type Command = {
  id: string;
  label: string;
  group: "Navigation" | "Actions";
  hint: string;
};

const COMMANDS: Command[] = [
  { id: "dashboard", label: "Dashboard", group: "Navigation", hint: "G D" },
  { id: "deployments", label: "Deployments", group: "Navigation", hint: "G P" },
  { id: "logs", label: "Logs", group: "Navigation", hint: "G L" },
  { id: "api-key", label: "Create API Key", group: "Actions", hint: "N K" },
  { id: "theme", label: "Toggle Dark Theme", group: "Actions", hint: "T D" },
  { id: "export", label: "Export Audit CSV", group: "Actions", hint: "E C" },
];

const GROUPS: Command["group"][] = ["Navigation", "Actions"];

function SearchIcon() {
  return (
    <svg className={styles.icon} width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function BoltIcon() {
  return (
    <svg className={styles.icon} width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M9 1.5L3.5 9H8l-1 5.5L12.5 7H8l1-5.5z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

export default function Component() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [last, setLast] = useState<Command | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const uid = useId();
  const titleId = `${uid}-title`;
  const listId = `${uid}-list`;
  const inputId = `${uid}-input`;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COMMANDS.filter(
      (c) => !q || c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)
    );
  }, [query]);

  const flat = useMemo(
    () => GROUPS.flatMap((g) => filtered.filter((c) => c.group === g)),
    [filtered]
  );

  const openPalette = useCallback(() => {
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  }, []);

  const closePalette = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const select = useCallback((cmd: Command) => {
    setLast(cmd);
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  // Global Ctrl/Cmd+K
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => {
          if (!o) {
            setQuery("");
            setActiveIndex(0);
          }
          return !o;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const onDialogKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closePalette();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (flat.length) setActiveIndex((i) => (i + 1) % flat.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (flat.length) setActiveIndex((i) => (i - 1 + flat.length) % flat.length);
    } else if (e.key === "Enter") {
      if (flat[activeIndex]) {
        e.preventDefault();
        select(flat[activeIndex]);
      }
    } else if (e.key === "Tab") {
      const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusables || focusables.length === 0) return;
      const first = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (!first || !lastEl) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  const activeCmd = flat[activeIndex];
  const activeId = activeCmd ? `${uid}-opt-${activeCmd.id}` : undefined;

  return (
    <div className={styles.root}>
      <div className={styles.bar} role="toolbar" aria-label="Workspace utilities">
        <button
          ref={triggerRef}
          type="button"
          className={styles.trigger}
          onClick={openPalette}
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <SearchIcon />
          <span className={styles.triggerLabel}>Quick jump (Ctrl+K)</span>
        </button>

        <div className={styles.status} role="status" aria-live="polite">
          <span className={styles.statusKey}>Last command</span>
          {last ? (
            <span className={`${styles.badge} ${styles.badgeSuccess}`}>{last.label}</span>
          ) : (
            <span className={`${styles.badge} ${styles.badgeInfo}`}>None yet</span>
          )}
        </div>
      </div>

      {open && (
        <div
          className={styles.backdrop}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closePalette();
          }}
        >
          <div
            ref={dialogRef}
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onKeyDown={onDialogKeyDown}
          >
            <h2 id={titleId} className={styles.title}>
              Command palette
            </h2>

            <div className={styles.searchRow}>
              <SearchIcon />
              <label htmlFor={inputId} className={styles.srOnly}>
                Search commands
              </label>
              <input
                id={inputId}
                ref={inputRef}
                className={styles.input}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={activeId}
                aria-autocomplete="list"
                autoComplete="off"
                placeholder="Type a command or search…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button type="button" className={styles.esc} onClick={closePalette} aria-label="Close command palette">
                Esc
              </button>
            </div>

            <div id={listId} role="listbox" aria-label="Commands" className={styles.list}>
              {flat.length === 0 && (
                <p className={styles.empty} role="status">
                  No commands match “{query}”.
                </p>
              )}
              {GROUPS.map((g) => {
                const items = filtered.filter((c) => c.group === g);
                if (!items.length) return null;
                const gid = `${uid}-grp-${g}`;
                return (
                  <div key={g} role="group" aria-labelledby={gid} className={styles.group}>
                    <div id={gid} className={styles.groupLabel}>
                      {g}
                    </div>
                    {items.map((c) => {
                      const idx = flat.indexOf(c);
                      const active = idx === activeIndex;
                      return (
                        <div
                          key={c.id}
                          id={`${uid}-opt-${c.id}`}
                          role="option"
                          aria-selected={active}
                          className={`${styles.option} ${active ? styles.optionActive : ""}`}
                          onMouseMove={() => setActiveIndex(idx)}
                          onClick={() => select(c)}
                        >
                          <BoltIcon />
                          <span className={styles.optionLabel}>{c.label}</span>
                          <kbd className={styles.kbd}>{c.hint}</kbd>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <div className={styles.footer}>
              <span className={styles.footerHint}>
                <span className={styles.num}>{flat.length}</span> result{flat.length === 1 ? "" : "s"} · ↑↓ to move · Enter to select
              </span>
              <button type="button" className={styles.cancel} onClick={closePalette}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
