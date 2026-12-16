import { AlertDialog, Card, useToast } from '@boundui/ui';
import styles from './patterns.module.css';

export interface DestructiveConfirmPatternProps {
  readonly keyName: string;
  readonly onRevoke: () => Promise<void>;
}

/** Golden pattern: destructive AlertDialog with safe Cancel-first focus and Toast feedback. */
export function DestructiveConfirmPattern({ keyName, onRevoke }: DestructiveConfirmPatternProps) {
  const { toast } = useToast();

  const handleConfirm = async () => {
    // Rejections stay inside AlertDialog as an inline alert; success closes and notifies via Toast.
    await onRevoke();
    toast({
      title: 'API key revoked',
      description: `${keyName} can no longer authenticate requests.`,
      tone: 'success',
    });
  };

  return (
    <Card
      title="Danger zone"
      description="Revoking a key disconnects every integration that uses it immediately."
      headerAction={
        <AlertDialog
          title={`Revoke ${keyName}?`}
          description="Requests signed with this credential will fail immediately. Create a replacement key first if a service still depends on it."
          confirmLabel="Revoke key"
          cancelLabel="Keep key"
          trigger="Revoke key"
          triggerVariant="destructive"
          onConfirm={handleConfirm}
        />
      }
    >
      <p className={styles.hint}>
        Active credential: <strong>{keyName}</strong>. Revoked keys remain in audit history for 90
        days.
      </p>
    </Card>
  );
}
