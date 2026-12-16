import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Dialog } from '@boundui/ui';
import type { ThemeMode } from '@boundui/tokens';
import { useCopyToClipboard } from '../lib/clipboard';
import { formatBrandTokenCss, type ExampleBrandSpec } from './workspace-brand-skins';
import styles from './WorkspacePreview.module.css';

interface BrandTokensDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly brand: ExampleBrandSpec;
  readonly theme: ThemeMode;
}

export function BrandTokensDialog({ open, onOpenChange, brand, theme }: BrandTokensDialogProps) {
  const [copied, setCopied] = useState(false);
  const copy = useCopyToClipboard();
  const snapshot = useMemo(() => formatBrandTokenCss(brand, theme), [brand, theme]);

  useEffect(() => {
    setCopied(false);
  }, [brand.id, theme, open]);

  const handleCopy = async () => {
    const ok = await copy(snapshot.css, {
      successTitle: `${brand.label} CSS copied`,
      successDescription: `${snapshot.count} token overrides copied to clipboard.`,
    });
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`${brand.label} token overrides`}
      description={
        brand.id === 'default'
          ? 'Bound default ships with zero custom overrides. Pick any example brand to inspect its CSS custom properties.'
          : `${snapshot.count} CSS custom properties for ${theme} mode, 0 component CSS edits. Notice this dialog itself inherits the active brand tokens and spring physics.`
      }
      footer={{ cancelLabel: 'Close' }}
    >
      <div className={styles.tokenDialogBody}>
        <div className={styles.tokenDialogMeta}>
          <div className={styles.tokenDialogBadges}>
            <Badge tone="success">WCAG AA/AAA verified</Badge>
            <Badge tone="neutral">{brand.motionLabel}</Badge>
            {brand.hybridAccentCard ? <Badge tone="info">Nested ThemeProvider</Badge> : null}
          </div>
          <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
            {copied ? 'Copied CSS' : 'Copy CSS'}
          </Button>
        </div>
        <pre className={styles.tokenCode}>
          <code>{snapshot.css}</code>
        </pre>
        <p className={styles.tokenDialogNote}>
          In your fork, place surface, accent, font, and motion values in{' '}
          <code>packages/tokens/src/protected/</code> and component radii in{' '}
          <code>packages/tokens/src/scoped/components.tokens.json</code>, then run{' '}
          <code>npm run build</code> to re-verify all 316 contrast pairs and 8 motion proofs.
        </p>
      </div>
    </Dialog>
  );
}
