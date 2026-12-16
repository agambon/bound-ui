import { useMemo, useRef, useState, useEffect } from 'react';
import { Alert, Badge, Button, Card, CheckboxGroup, Tabs, useToast } from '@bound/ui';
import styles from './Component.module.css';

type Role = 'viewer' | 'operator' | 'admin';
type Resource = 'deployments' | 'billing' | 'audit';
type Matrix = Record<Role, Record<Resource, string[]>>;

const ROLES: readonly { value: Role; label: string; summary: string }[] = [
  { value: 'viewer', label: 'Viewer', summary: 'Read-only access for stakeholders and auditors.' },
  { value: 'operator', label: 'Operator', summary: 'Day-to-day operators who ship and maintain services.' },
  { value: 'admin', label: 'Admin', summary: 'Full control, including approvals and spend.' },
];

const RESOURCES: readonly { value: Resource; label: string; description: string }[] = [
  { value: 'deployments', label: 'Deployments', description: 'Releases, rollbacks, and environment changes.' },
  { value: 'billing', label: 'Billing', description: 'Invoices, plans, and payment methods.' },
  { value: 'audit', label: 'Audit Logs', description: 'Immutable record of account activity.' },
];

const OPTIONS = [
  { value: 'read', label: 'Read', description: 'View records and history.' },
  { value: 'write', label: 'Write', description: 'Create and edit records.' },
  { value: 'approve', label: 'Approve', description: 'Sign off on pending requests.' },
] as const;

const INITIAL: Matrix = {
  viewer: { deployments: ['read'], billing: [], audit: ['read'] },
  operator: { deployments: ['read', 'write'], billing: ['read'], audit: ['read'] },
  admin: {
    deployments: ['read', 'write', 'approve'],
    billing: ['read', 'write', 'approve'],
    audit: ['read', 'write', 'approve'],
  },
};

function clone(m: Matrix): Matrix {
  return JSON.parse(JSON.stringify(m)) as Matrix;
}

function sameSet(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((v) => b.includes(v));
}

function changedCount(draft: Matrix, saved: Matrix, role?: Role) {
  let n = 0;
  for (const r of ROLES) {
    if (role && r.value !== role) continue;
    for (const res of RESOURCES) {
      if (!sameSet(draft[r.value][res.value], saved[r.value][res.value])) n += 1;
    }
  }
  return n;
}

function ShieldIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l8 3v6c0 4.5-3.2 8.2-8 9-4.8-.8-8-4.5-8-9V6l8-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export default function Component() {
  const { toast } = useToast();
  const [saved, setSaved] = useState<Matrix>(() => clone(INITIAL));
  const [draft, setDraft] = useState<Matrix>(() => clone(INITIAL));
  const [role, setRole] = useState<Role>('viewer');
  const [saving, setSaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const dirtyTotal = useMemo(() => changedCount(draft, saved), [draft, saved]);
  const dirty = dirtyTotal > 0;

  const update = (r: Role, res: Resource, next: string[]) => {
    setDraft((prev) => ({ ...prev, [r]: { ...prev[r], [res]: next } }));
  };

  const handleReset = () => {
    setDraft(clone(saved));
    toast({ id: 'perm-reset', title: 'Changes discarded', description: 'Permissions match the last saved version.', tone: 'neutral' });
  };

  const handleSave = () => {
    setSaving(true);
    timer.current = setTimeout(() => {
      setSaved(clone(draft));
      setSaving(false);
      toast({ id: 'perm-save', title: 'Permissions saved', description: `${dirtyTotal} resource ${dirtyTotal === 1 ? 'area' : 'areas'} updated.`, tone: 'success' });
    }, 700);
  };

  const items = ROLES.map((r) => {
    const roleDirty = changedCount(draft, saved, r.value);
    return {
      value: r.value,
      label: roleDirty > 0 ? `${r.label} *` : r.label,
      content: (
        <div className={styles.panel}>
          <p className={styles.summary}>{r.summary}</p>
          <div className={styles.grid}>
            {RESOURCES.map((res) => {
              const count = draft[r.value][res.value].length;
              return (
                <Card
                  key={res.value}
                  title={res.label}
                  headingLevel={4}
                  description={res.description}
                  surface="subtle"
                  headerAction={<Badge>{`${count} of ${OPTIONS.length}`}</Badge>}
                >
                  <CheckboxGroup
                    label={`${res.label} permissions for ${r.label}`}
                    labelHidden
                    selectAllLabel="All permissions"
                    options={OPTIONS}
                    value={draft[r.value][res.value]}
                    onValueChange={(next) => update(r.value, res.value, next)}
                    disabled={saving}
                  />
                </Card>
              );
            })}
          </div>
        </div>
      ),
    };
  });

  return (
    <div className={styles.root}>
      <Card
        title="Roles and permissions"
        headingLevel={2}
        description="Choose a role, then set what it can do in each resource area."
        headerAction={
          <span className={styles.icon}>
            <ShieldIcon />
          </span>
        }
        footer={
          <div className={styles.actions}>
            <Button variant="secondary" onClick={handleReset} disabled={!dirty || saving}>
              Reset
            </Button>
            <Button variant="primary" onClick={handleSave} loading={saving} disabled={!dirty}>
              Save Permissions
            </Button>
          </div>
        }
      >
        <div className={styles.stack}>
          {dirty ? (
            <Alert tone="warning" title="You have unsaved changes.">
              {`${dirtyTotal} permission ${dirtyTotal === 1 ? 'group has' : 'groups have'} been edited. Save to apply them or reset to discard.`}
            </Alert>
          ) : null}
          <Tabs value={role} onValueChange={(v) => setRole(v as Role)} items={items} />
        </div>
      </Card>
    </div>
  );
}
