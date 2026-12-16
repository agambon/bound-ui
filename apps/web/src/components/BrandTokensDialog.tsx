import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Dialog, Tabs, useToast } from '@boundui/ui';
import { THEME_META, THEME_MODES } from '@boundui/contracts/literals';
import { useCopyToClipboard } from '../lib/clipboard';
import { downloadTextFile } from '../lib/download';
import {
  encodeThemePreset,
  getMotionFeel,
  type CompiledThemeRecipe,
} from './workspace-brand-skins';
import styles from './WorkspacePreview.module.css';

interface BrandTokensDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly label: string;
  readonly compiled: CompiledThemeRecipe;
}

const TAILWIND_AND_FIGMA_SNIPPET = `/* 1. App entry CSS (Tailwind v4 + Bound UI) */
@layer reset, theme, base, bound, components, utilities;
@import 'tailwindcss';
@import './styles/bound-tokens/tokens.css';
@import './styles/bound-tokens/tokens.tailwind.css';
@import '@boundui/ui/base.css';
@import '@boundui/ui/styles.css';

/* 2. Compile your downloaded bound.theme.json with full 388-pair + 8-motion proofs */
npx @boundui/cli tokens build --theme bound.theme.json --out src/styles/bound-tokens

/* 3. Figma Variables / Tokens Studio sync */
/* Import the generated tokens.dtcg.json (or bound.theme.json) via Tokens Studio */
/* or Figma's native W3C DTCG Variables importer. Note: no Figma component kit ships yet. */`;

export function BrandTokensDialog({ open, onOpenChange, label, compiled }: BrandTokensDialogProps) {
  const [tab, setTab] = useState<'json' | 'css' | 'bridge'>('json');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copy = useCopyToClipboard();
  const { toast } = useToast();

  const presetCode = useMemo(() => encodeThemePreset(compiled.recipe), [compiled.recipe]);
  const themeJsonText = useMemo(
    () => `${JSON.stringify(compiled.themeJson, null, 2)}\n`,
    [compiled.themeJson],
  );
  const motionLabel = getMotionFeel(compiled.recipe.motionFeel).shortLabel;

  useEffect(() => {
    setCopiedKey(null);
  }, [presetCode, open]);

  const handleCopy = async (key: string, text: string, title: string) => {
    const ok = await copy(text, {
      successTitle: title,
      successDescription: `Preset ${presetCode} copied to clipboard.`,
    });
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const handleDownload = (filename: string, text: string) => {
    downloadTextFile(filename, text);
    toast({
      title: `Downloaded ${filename}`,
      description: `Run npx @boundui/cli tokens build --theme ${filename} to compile and verify all 388 contrast pairs.`,
      tone: 'success',
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={`Export ${label} theme`}
      description="Download bound.theme.json for verified CLI builds and Figma DTCG import, or copy ready-to-paste CSS tokens. Notice this dialog inherits your active theme tokens live."
      footer={{ cancelLabel: 'Close' }}
    >
      <div className={styles.tokenDialogBody}>
        <div className={styles.tokenDialogMeta}>
          <div className={styles.tokenDialogBadges}>
            <Badge tone={compiled.allThemesPassContrast ? 'success' : 'danger'}>
              {compiled.allThemesPassContrast
                ? 'WCAG AA/AAA verified (4 themes)'
                : 'Contrast warning'}
            </Badge>
            <Badge tone="neutral">{motionLabel}</Badge>
            <Badge tone="neutral">{presetCode}</Badge>
          </div>
          <div className={styles.exportContrastRow}>
            {THEME_MODES.map((mode) => (
              <span key={mode} className={styles.exportContrastChip}>
                {THEME_META[mode].shortLabel}: {compiled.accents[mode].primaryContrast.toFixed(1)}:1
              </span>
            ))}
          </div>
        </div>

        <Tabs
          value={tab}
          onValueChange={(next) => {
            if (next === 'json' || next === 'css' || next === 'bridge') setTab(next);
          }}
          items={[
            {
              value: 'json',
              label: 'bound.theme.json (CLI + DTCG)',
              content: (
                <div className={styles.exportPane}>
                  <div className={styles.exportActions}>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleDownload('bound.theme.json', themeJsonText)}
                    >
                      Download bound.theme.json
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        void handleCopy('json', themeJsonText, 'Copied bound.theme.json')
                      }
                    >
                      {copiedKey === 'json' ? 'Copied JSON' : 'Copy JSON'}
                    </Button>
                  </div>
                  <pre className={styles.tokenCode}>
                    <code>{themeJsonText}</code>
                  </pre>
                  <p className={styles.tokenDialogNote}>
                    Compile in your app with{' '}
                    <code>
                      npx @boundui/cli tokens build --theme bound.theme.json --out
                      src/styles/bound-tokens
                    </code>{' '}
                    to emit verified <code>tokens.css</code>, <code>tokens.tailwind.css</code>, and{' '}
                    <code>tokens.dtcg.json</code>.
                  </p>
                </div>
              ),
            },
            {
              value: 'css',
              label: 'tokens.css',
              content: (
                <div className={styles.exportPane}>
                  <div className={styles.exportActions}>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleDownload('tokens.css', compiled.cssText)}
                    >
                      Download tokens.css
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleCopy('css', compiled.cssText, 'Copied tokens.css')}
                    >
                      {copiedKey === 'css' ? 'Copied CSS' : 'Copy CSS'}
                    </Button>
                  </div>
                  <pre className={styles.tokenCode}>
                    <code>{compiled.cssText}</code>
                  </pre>
                </div>
              ),
            },
            {
              value: 'bridge',
              label: 'Tailwind v4 & Figma',
              content: (
                <div className={styles.exportPane}>
                  <div className={styles.exportActions}>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        void handleCopy(
                          'bridge',
                          TAILWIND_AND_FIGMA_SNIPPET,
                          'Copied setup snippet',
                        )
                      }
                    >
                      {copiedKey === 'bridge' ? 'Copied snippet' : 'Copy snippet'}
                    </Button>
                  </div>
                  <pre className={styles.tokenCode}>
                    <code>{TAILWIND_AND_FIGMA_SNIPPET}</code>
                  </pre>
                </div>
              ),
            },
          ]}
        />
      </div>
    </Dialog>
  );
}
