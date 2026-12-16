import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, CommandPalette, useToast } from '@bound/ui';
import type { ComponentProps } from 'react';
import styles from './Component.module.css';

type Items = ComponentProps<typeof CommandPalette>['items'];

export default function Component() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const items: Items = useMemo(() => {
    const run = (label: string, message?: string) => () => {
      setLast(label);
      setOpen(false);
      if (message) {
        toast({ id: 'quick-jump', title: message, tone: 'success' });
      }
    };
    return [
      { id: 'nav-dashboard', group: 'Navigation', label: 'Dashboard', hint: 'G D', onSelect: run('Dashboard') },
      { id: 'nav-deployments', group: 'Navigation', label: 'Deployments', hint: 'G P', onSelect: run('Deployments') },
      { id: 'nav-logs', group: 'Navigation', label: 'Logs', hint: 'G L', onSelect: run('Logs') },
      { id: 'act-key', group: 'Actions', label: 'Create API Key', onSelect: run('Create API Key', 'API key created') },
      { id: 'act-theme', group: 'Actions', label: 'Toggle Dark Theme', onSelect: run('Toggle Dark Theme', 'Theme toggled') },
      { id: 'act-csv', group: 'Actions', label: 'Export Audit CSV', onSelect: run('Export Audit CSV', 'Audit CSV exported') },
    ];
  }, [toast]);

  return (
    <div className={styles.bar}>
      <Button variant="secondary" size="sm" ariaExpanded={open} onClick={() => setOpen(true)}>
        <span className={styles.trigger}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          Quick jump (Ctrl+K)
        </span>
      </Button>
      <Badge tone={last ? 'info' : 'neutral'}>{last ? `Last: ${last}` : 'No command yet'}</Badge>
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        items={items}
        label="Workspace quick jump"
        placeholder="Search commands"
      />
    </div>
  );
}
