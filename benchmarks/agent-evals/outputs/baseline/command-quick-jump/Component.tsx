import { useEffect, useId, useMemo, useRef, useState } from "react";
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
  { id: "create-key", label: "Create API Key", group: "Actions", hint: "C K" },
  { id: "toggle-theme", label: "Toggle Dark Theme", group: "Actions", hint: "T D" },
  { id: "export-csv", label: "Export Audit CSV", group: "Actions", hint: "E C" },
];

const GROUPS: Command["group"][] = ["Navigation", "Actions"];

function SearchIcon() {
  return (
    <svg className={styles.icon} aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="9" r="5.5" />
      <path d="M13.5 13.5L17 17" />
    </svg>
  );
}

function BoltIcon() {
  return (
    <svg className={styles.icon} aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 2L4 11h5l-1 7 7-9h-5l1-7z" />
    </svg>
  );
}

export default function Component() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [lastCommand, setLastCommand] = useState<string | null>(null);

  const titleId = useId();
  const inputId = useId();
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COMMANDS.filter(
      (c) => !q || c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
    );
  }, [query]);

  const grouped = useMemo(
    () =>
      GROUPS.map((g) => ({ group: g, items: filtered.filter((c) => c.group === g) })).filter(
        (g) => g.items.length > 0,
      ),
    [filtered],
  );

  const flat = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  const closePalette = () => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  };

  const select = (cmd: Command) => {
    setLastCommand(cmd.label);
    closePalette();
  };

  // Global shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Focus management
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      inputRef.current?.focus();
    } else if (wasOpen.current) {
      wasOpen.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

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
      e.preventDefault();
      const cmd = flat[activeIndex];
      if (cmd) select(cmd);
    } else if (e.key === "Tab") {
      const nodes = dialogRef.current?.querySelectorAll<HTMLElement>("input, button:not([disabled])");
      if (!nodes || nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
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

  const activeId = flat[activeIndex] ? `${listId}-${flat[activeIndex].id}` : undefined;

  return (
    <div className={styles.root}>
      <div className={styles.bar}>
        <button
          ref={triggerRef}
          type="button"
          className={styles.trigger}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <SearchIcon />
          <span className={styles.triggerLabel}>Quick jump (Ctrl+K)</span>
        </button>
        <div className={styles.status} role="status" aria-live="polite">
          <span className={styles.statusKey}>Last command</span>
          {lastCommand ? (
            <span className={styles.badge}>{lastCommand}</span>
          ) : (
            <span className={styles.badgeEmpty}>None yet</span>
          )}
        </div>
      </div>

      {open && (
        <div
          className={styles.scrim}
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
                ref={inputRef}
                id={inputId}
                className={styles.input}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={activeId}
                aria-autocomplete="list"
                placeholder="Search commands..."
                autoComplete="off"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
              />
            </div>

            <div id={listId} role="listbox" aria-label="Commands" className={styles.list}>
              {grouped.map(({ group, items }) => (
                <div key={group} role="group" aria-labelledby={`${listId}-g-${group}`} className={styles.group}>
                  <div id={`${listId}-g-${group}`} className={styles.groupLabel}>
                    {group}
                  </div>
                  {items.map((cmd) => {
                    const idx = flat.indexOf(cmd);
                    const active = idx === activeIndex;
                    return (
                      <div
                        key={cmd.id}
                        id={`${listId}-${cmd.id}`}
                        role="option"
                        aria-selected={active}
                        className={`${styles.option} ${active ? styles.optionActive : ""}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => select(cmd)}
                      >
                        <BoltIcon />
                        <span className={styles.optionLabel}>{cmd.label}</span>
                        <kbd className={styles.kbd}>{cmd.hint}</kbd>
                      </div>
                    );
                  })}
                </div>
              ))}
              {flat.length === 0 && (
                <p className={styles.empty} role="status">
                  No commands match &ldquo;{query}&rdquo;.
                </p>
              )}
            </div>

            <div className={styles.footer}>
              <span className={styles.footerHint}>Arrows to move, Enter to run, Esc to close</span>
              <button type="button" className={styles.closeBtn} onClick={closePalette}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
