import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Badge, Button, Input, Link, Slider, Switch, Tabs, useToast } from '@boundui/ui';
import { useResolvedTheme } from '@boundui/ui/theme';
import { THEME_META, THEME_MODES } from '@boundui/contracts/literals';
import { useCopyToClipboard } from '../../lib/clipboard';
import { downloadTextFile } from '../../lib/download';
import { trackEvent } from '../../lib/track-event';
import { Icon } from '../Icon';
import {
  BRAND_PRESETS,
  BRAND_TOKEN_NAMES,
  CHROMA_RANGE,
  DEFAULT_BRAND_PRESET,
  HUE_RANGE,
  HUE_SPECTRUM_GRADIENT,
  PREVIEW_ALIAS_TOKEN_NAMES,
  buildBrandTokensExport,
  normalizeHue,
  solveBrandAccent,
} from './oklch-brand';
import styles from './BrandAccentPlayground.module.css';

const DEFAULT_SAMPLE_INPUT = 'Focus or select text to preview accent tokens';
const HUE_SPECTRUM_STYLE = { '--hue-spectrum': HUE_SPECTRUM_GRADIENT } as CSSProperties;

const formatHue = (value: number): string => `${Math.round(value)}°`;
const formatChroma = (value: number): string => value.toFixed(3);

export function BrandAccentPlayground() {
  const headingId = useId();
  const stageId = useId();
  const theme = useResolvedTheme();
  const { toast } = useToast();
  const copyToClipboard = useCopyToClipboard();
  const previewRef = useRef<HTMLDivElement | null>(null);

  const [hue, setHue] = useState(DEFAULT_BRAND_PRESET.hue);
  const [chroma, setChroma] = useState(DEFAULT_BRAND_PRESET.chroma);
  const [sampleToggle, setSampleToggle] = useState(true);
  const [sampleInput, setSampleInput] = useState(DEFAULT_SAMPLE_INPUT);
  const [previewTab, setPreviewTab] = useState('overview');

  const solved = useMemo(() => solveBrandAccent(hue, chroma), [hue, chroma]);
  const activeTheme = solved.themes[theme];

  const normalizedHue = normalizeHue(hue);
  const isPresetMatch = (presetHue: number, presetChroma: number) =>
    normalizedHue === presetHue && Math.abs(chroma - presetChroma) < 0.0005;
  const isDefault = isPresetMatch(DEFAULT_BRAND_PRESET.hue, DEFAULT_BRAND_PRESET.chroma);

  const presetDots = useMemo(
    () =>
      BRAND_PRESETS.map((preset) => ({
        preset,
        hex: solveBrandAccent(preset.hue, preset.chroma).themes[theme].primaryBgHex,
      })),
    [theme],
  );

  useEffect(() => {
    const node = previewRef.current;
    if (!node) return;
    if (isDefault) {
      for (const name of BRAND_TOKEN_NAMES) {
        node.style.removeProperty(name);
      }
      for (const name of PREVIEW_ALIAS_TOKEN_NAMES) {
        node.style.removeProperty(name);
      }
      return;
    }
    for (const name of BRAND_TOKEN_NAMES) {
      node.style.setProperty(name, activeTheme.cssVars[name]);
    }
    const primaryBg = activeTheme.cssVars['--bound-action-primary-bg'];
    for (const name of PREVIEW_ALIAS_TOKEN_NAMES) {
      node.style.setProperty(name, primaryBg);
    }
  }, [activeTheme, isDefault]);

  const handleReset = () => {
    setHue(DEFAULT_BRAND_PRESET.hue);
    setChroma(DEFAULT_BRAND_PRESET.chroma);
  };

  const handleResetSample = () => {
    setSampleInput(DEFAULT_SAMPLE_INPUT);
    setSampleToggle(true);
    toast({
      title: 'Sample preview reset',
      description: 'Reset sample controls without changing your brand accent.',
      tone: 'info',
    });
  };

  const handleCopyJson = () => {
    const json = buildBrandTokensExport(hue, chroma);
    trackEvent('brand_accent_export', { action: 'copy' });
    void copyToClipboard(json, {
      successTitle: 'Copied brand accent JSON',
      successDescription:
        'Apply with node scripts/apply-brand-accent.mjs brand-accent.json and ALLOW_PROTECTED_TOKEN_EDIT=1.',
      errorTitle: 'Copy failed',
      errorDescription: 'Use Download brand-accent.json to save the token file.',
    });
  };

  const handleDownloadJson = () => {
    const json = buildBrandTokensExport(hue, chroma);
    trackEvent('brand_accent_export', { action: 'download' });
    downloadTextFile('brand-accent.json', json);
    toast({
      title: 'Downloaded brand-accent.json',
      description:
        'Apply with node scripts/apply-brand-accent.mjs brand-accent.json, then rebuild with ALLOW_PROTECTED_TOKEN_EDIT=1.',
      tone: 'success',
    });
  };

  const readoutChipStyle = { '--swatch-bg': activeTheme.primaryBgHex } as CSSProperties;
  const clampMessage = activeTheme.gamutClamped
    ? `(sRGB clamped to ${activeTheme.clampedPrimaryChroma.toFixed(3)})`
    : activeTheme.cappedForContrast
      ? `(High Contrast cap ${activeTheme.clampedPrimaryChroma.toFixed(3)})`
      : null;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.head}>
        <h2 id={headingId} className={styles.sectionTitle}>
          Try your own brand accent
        </h2>
        <p className={styles.sectionText}>
          Shift the OKLCH accent hue and chroma to preview how Bound UI derives Light, Dark, and
          High Contrast tokens while holding WCAG contrast floors.
        </p>
      </div>

      <div className={styles.card}>
        <div className={styles.controls}>
          <div className={styles.presetBar}>
            <span className={styles.blockLabel}>Brand presets</span>
            <div className={styles.presetList}>
              {presetDots.map(({ preset, hex }) => {
                const active = isPresetMatch(preset.hue, preset.chroma);
                const dotStyle = { '--swatch-bg': hex } as CSSProperties;
                return (
                  <Button
                    key={preset.id}
                    variant="secondary"
                    size="sm"
                    ariaPressed={active}
                    onClick={() => {
                      setHue(preset.hue);
                      setChroma(preset.chroma);
                    }}
                  >
                    <span className={styles.presetDot} style={dotStyle} aria-hidden="true" />
                    {preset.label}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className={styles.slidersGrid}>
            <div className={styles.hueControl}>
              <Slider
                label={`Hue (${HUE_RANGE.min}° to ${HUE_RANGE.max}°)`}
                min={HUE_RANGE.min}
                max={HUE_RANGE.max}
                step={HUE_RANGE.step}
                value={hue}
                onValueChange={setHue}
                formatValue={formatHue}
              />
              <div className={styles.hueSpectrumWrap} aria-hidden="true">
                <div className={styles.hueSpectrum} style={HUE_SPECTRUM_STYLE} />
              </div>
            </div>
            <Slider
              label={`Chroma (${CHROMA_RANGE.min} to ${CHROMA_RANGE.max})`}
              min={CHROMA_RANGE.min}
              max={CHROMA_RANGE.max}
              step={CHROMA_RANGE.step}
              value={chroma}
              onValueChange={setChroma}
              formatValue={formatChroma}
            />
          </div>

          <div className={styles.toolbarRow}>
            <div className={styles.readout}>
              <span className={styles.readoutChip} style={readoutChipStyle} aria-hidden="true" />
              <span>{activeTheme.cssVars['--bound-action-primary-bg']}</span>
              <span className={styles.readoutHex}>{activeTheme.primaryBgHex}</span>
              {clampMessage ? <span className={styles.clampNote}>{clampMessage}</span> : null}
            </div>
            <div className={styles.actions}>
              <Button variant="ghost" size="sm" disabled={isDefault} onClick={handleReset}>
                <Icon name="reset" />
                {`Reset to ${DEFAULT_BRAND_PRESET.label}`}
              </Button>
              <Button variant="secondary" size="sm" onClick={handleCopyJson}>
                <Icon name="copy" />
                Copy JSON
              </Button>
              <Button variant="secondary" size="sm" onClick={handleDownloadJson}>
                <Icon name="download" />
                Download brand-accent.json
              </Button>
            </div>
          </div>

          <p className={styles.exportNote}>
            Apply the exported file with{' '}
            <code>node scripts/apply-brand-accent.mjs brand-accent.json</code>, then rebuild and
            clear the protected-token gate with <code>ALLOW_PROTECTED_TOKEN_EDIT=1</code>{' '}
            (PowerShell: <code>$env:ALLOW_PROTECTED_TOKEN_EDIT = &apos;1&apos;</code>) or the{' '}
            <code>approved-token-change</code> PR label.
          </p>
        </div>

        <div ref={previewRef} id={stageId} className={styles.stage} data-nosnippet="">
          <div className={styles.stageHead}>
            <div className={styles.stageTitleGroup}>
              <h3 className={styles.stageTitle}>Live component preview</h3>
              <p className={styles.stageNote}>
                Interactive sample only. Controls here test your accent tokens and do not change
                site settings.
              </p>
            </div>
            <div className={styles.stageMeta}>
              <span className={styles.stageTheme}>{THEME_META[theme].label}</span>
              <Badge tone="info">Scoped accent</Badge>
            </div>
          </div>

          <div className={styles.stageRow}>
            <Button
              variant="primary"
              onClick={() =>
                toast({
                  title: 'Brand accent applied in preview',
                  description: `${activeTheme.cssVars['--bound-action-primary-bg']} (${activeTheme.primaryContrast.toFixed(2)}:1 ${activeTheme.primaryGrade}).`,
                  tone: 'success',
                })
              }
            >
              Primary action
            </Button>
            <Button variant="secondary" onClick={handleResetSample}>
              Secondary
            </Button>
            <Switch
              label="Sample switch"
              checked={sampleToggle}
              onCheckedChange={setSampleToggle}
            />
          </div>

          <div className={styles.stageFormRow}>
            <Input
              label="Sample input"
              value={sampleInput}
              onValueChange={setSampleInput}
              placeholder="Focus to inspect brand focus ring"
            />
            <div className={styles.stageLinkWrap}>
              <Link href={`#${stageId}`}>Sample link</Link>
            </div>
          </div>

          <div className={styles.stageTabs}>
            <Tabs
              value={previewTab}
              onValueChange={setPreviewTab}
              items={[
                {
                  value: 'overview',
                  label: 'Overview',
                  content: (
                    <p className={styles.tabCopy}>
                      Primary actions, switch tracks, links, focus outlines, text selection, and
                      active indicators recalculate together while staying inside the sRGB gamut.
                    </p>
                  ),
                },
                {
                  value: 'export',
                  label: 'Export ready',
                  content: (
                    <p className={styles.tabCopy}>
                      Download <code>brand-accent.json</code> and run{' '}
                      <code>node scripts/apply-brand-accent.mjs brand-accent.json</code> to patch
                      all four protected semantic theme files cleanly, then verify with{' '}
                      <code>ALLOW_PROTECTED_TOKEN_EDIT=1</code> or{' '}
                      <code>approved-token-change</code>.
                    </p>
                  ),
                },
              ]}
            />
          </div>
        </div>

        <div className={styles.proofSection}>
          <h3 className={styles.proofTitle}>Four-theme contrast proof</h3>
          <div className={styles.proofGrid}>
            {THEME_MODES.map((mode) => {
              const entry = solved.themes[mode];
              const isActiveTheme = mode === theme;
              const swatchStyle = {
                '--swatch-bg': entry.primaryBgHex,
                '--swatch-fg': entry.primaryFgHex,
              } as CSSProperties;
              return (
                <article
                  key={mode}
                  className={styles.proofTile}
                  data-active={isActiveTheme || undefined}
                >
                  <div className={styles.proofSwatch} style={swatchStyle} aria-hidden="true">
                    <span className={styles.proofSampleText}>Aa</span>
                    <span className={styles.proofSwatchHex}>{entry.primaryBgHex}</span>
                  </div>
                  <div className={styles.proofBody}>
                    <div className={styles.proofTileHead}>
                      <span className={styles.proofThemeName}>{THEME_META[mode].label}</span>
                      {isActiveTheme ? <span className={styles.proofActiveTag}>Active</span> : null}
                    </div>
                    <div className={styles.proofMetrics}>
                      <div className={styles.proofMetricRow}>
                        <span className={styles.proofMetricLabel}>Primary</span>
                        <span>{`${entry.primaryContrast.toFixed(2)}:1 ${entry.primaryGrade}`}</span>
                      </div>
                      <div className={styles.proofMetricRow}>
                        <span className={styles.proofMetricLabel}>Link</span>
                        <span>{`${entry.linkContrast.toFixed(2)}:1 ${entry.linkGrade}`}</span>
                      </div>
                    </div>
                    <Badge tone={entry.allPass ? 'success' : 'danger'}>
                      {entry.allPass ? `Pass ${entry.primaryGrade}` : 'Fails floor'}
                    </Badge>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
