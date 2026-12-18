import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Dialog, Link, Tabs, useToast } from '@boundui/ui';
import { THEME_META, THEME_MODES } from '@boundui/contracts/literals';
import { useCopyToClipboard } from '../lib/clipboard';
import { downloadTextFile } from '../lib/download';
import { MANIFEST } from '../lib/tokens';
import { trackEvent } from '../lib/track-event';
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

const CONTRAST_PAIR_COUNT = MANIFEST.contrastPairs.length;
const MOTION_PROOF_COUNT = MANIFEST.motionProofs.length;

const TAILWIND_AND_FIGMA_SNIPPET = `/* 1. App entry CSS (Tailwind v4 + Bound UI) */
@layer reset, theme, base, bound, components, utilities;
@import 'tailwindcss';
@import './styles/bound-tokens/tokens.css';
@import './styles/bound-tokens/tokens.tailwind.css';
@import '@boundui/ui/base.css';
@import '@boundui/ui/styles.css';

/* 2. Compile bound.theme.json with all ${CONTRAST_PAIR_COUNT} contrast pairs and ${MOTION_PROOF_COUNT} motion proofs */
/* Automatically updates protectedTokenGlobs and tokensManifest in bound-guard.config.json. */
npx @boundui/cli tokens build --theme bound.theme.json --out src/styles/bound-tokens

/* 3. Self-hosted fonts (--bound-font-sans, --bound-font-display, --bound-font-mono) */
/* Default stacks use Bound Type (https://boundtype.dev, SIL OFL 1.1) with system fallbacks. */
/* Download Bound Type or swap typography stacks in bound.theme.json, then re-run tokens build. */

/* 4. Figma Variables / Tokens Studio sync */
/* Import the generated tokens.dtcg.json (or bound.theme.json) via Tokens Studio */
/* or Figma's native W3C DTCG Variables importer. */`;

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

  const handleCopy = async (key: 'json' | 'css' | 'bridge', text: string, title: string) => {
    trackEvent('brand_accent_export', { format: key, action: 'copy' });
    const ok = await copy(text, {
      successTitle: title,
      successDescription: `Preset ${presetCode} copied to clipboard.`,
    });
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const handleDownload = (format: 'json' | 'css', filename: string, text: string) => {
    trackEvent('brand_accent_export', { format, action: 'download' });
    downloadTextFile(filename, text);
    toast({
      title: `Downloaded ${filename}`,
      description: `Run npx @boundui/cli tokens build --theme ${filename} to run all ${CONTRAST_PAIR_COUNT} contrast checks.`,
      tone: 'success',
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={`Export ${label} theme`}
      description="Download bound.theme.json for verified CLI builds and Figma DTCG import, or copy layered CSS tokens directly."
      footer={{ cancelLabel: 'Close' }}
    >
      <div className={styles.tokenDialogBody}>
        <div className={styles.tokenDialogMeta}>
          <div className={styles.tokenDialogBadges}>
            <Badge tone={compiled.allThemesPassContrast ? 'success' : 'danger'}>
              {compiled.allThemesPassContrast
                ? 'Accent contrast solved (4 themes)'
                : 'Contrast warning'}
            </Badge>
            <Badge tone="neutral">{motionLabel}</Badge>
          </div>
          <div className={styles.exportContrastRow}>
            {THEME_MODES.map((mode) => (
              <span key={mode} className={styles.exportContrastChip}>
                {THEME_META[mode].shortLabel}: {compiled.accents[mode].primaryContrast.toFixed(1)}:1
              </span>
            ))}
          </div>
        </div>
        <p className={styles.tokenDialogNote}>
          Preset ID: <code>{presetCode}</code>. Full {CONTRAST_PAIR_COUNT}-pair WCAG and{' '}
          {MOTION_PROOF_COUNT}-proof motion verification runs during the CLI build.
          {compiled.recipe.typography !== 'system' ? (
            <>
              {' '}
              Self-host the free font files from{' '}
              <Link href="https://boundtype.dev" external>
                Bound Type
              </Link>{' '}
              (or pick System UI for zero web fonts).
            </>
          ) : null}{' '}
          Need custom spring physics beyond the 6 presets?{' '}
          <Link href={`/motion/?preset=${compiled.recipe.motionFeel}`}>Tune in Motion</Link> and
          pass <code>--motion motion.tokens.json</code>.
        </p>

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
                      onClick={() => handleDownload('json', 'bound.theme.json', themeJsonText)}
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
                    <code>tokens.dtcg.json</code>. The CLI automatically updates both{' '}
                    <code>protectedTokenGlobs</code> and <code>tokensManifest</code> in{' '}
                    <code>bound-guard.config.json</code>.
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
                      onClick={() => handleDownload('css', 'tokens.css', compiled.cssText)}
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
