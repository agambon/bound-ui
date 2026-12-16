import { useState } from 'react';
import { AlertDialog, Badge, Card, Button, useToast } from '@bound/ui';
import styles from './Component.module.css';

interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  lastUsed: string;
}

const INITIAL_KEYS: ApiKey[] = [
  { id: 'k1', name: 'Production server', prefix: 'bk_live_8f3a', lastUsed: '2 minutes ago' },
  { id: 'k2', name: 'CI pipeline', prefix: 'bk_live_c91d', lastUsed: 'Yesterday at 4:12 PM' },
  { id: 'k3', name: 'Local development', prefix: 'bk_test_27be', lastUsed: '12 days ago' },
];

function KeyIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l9-9M16 7l3 3" />
    </svg>
  );
}

export default function Component() {
  const { toast } = useToast();
  const [keys, setKeys] = useState<ApiKey[]>(INITIAL_KEYS);
  const [target, setTarget] = useState<ApiKey | null>(null);

  const handleConfirm = () => {
    if (!target) return;
    const revoked = target;
    setKeys((current) => current.filter((key) => key.id !== revoked.id));
    setTarget(null);
    toast({
      title: 'API key revoked',
      description: `${revoked.name} (${revoked.prefix}) can no longer authenticate.`,
    });
  };

  return (
    <div className={styles.root}>
      <Card
        title="API keys"
        description="Keys that currently have access to your account."
        headerAction={<Badge>{keys.length} active</Badge>}
      >
        {keys.length === 0 ? (
          <p className={styles.empty}>No active API keys. Every key has been revoked.</p>
        ) : (
          <ul className={styles.list}>
            {keys.map((key) => (
              <li key={key.id} className={styles.row}>
                <span className={styles.icon}>
                  <KeyIcon />
                </span>
                <div className={styles.details}>
                  <span className={styles.name}>{key.name}</span>
                  <span className={styles.meta}>
                    <code className={styles.prefix}>{key.prefix}…</code>
                    <span>Last used {key.lastUsed}</span>
                  </span>
                </div>
                <Button variant="destructive" size="sm" onClick={() => setTarget(key)}>
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <AlertDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        title={target ? `Revoke "${target.name}"?` : 'Revoke API key?'}
        description={
          target
            ? `The key ${target.prefix}… will stop working immediately. Any application using it will lose access, and this cannot be undone.`
            : ''
        }
        confirmLabel="Confirm revoke"
        cancelLabel="Cancel"
        onConfirm={handleConfirm}
      />
    </div>
  );
}
