import { useEffect, useState, type CSSProperties } from 'react';
import {
  Badge,
  Button,
  Field,
  Input,
  Link,
  Select,
  Slider,
  ToggleGroup,
  type ToggleGroupOption,
} from '@boundui/ui';
import {
  DENSITY_MODES,
  DIRECTIONS,
  MOTION_MODES,
  THEME_META,
  THEME_MODES,
  type DensityMode,
  type Direction,
  type MotionMode,
  type ThemeMode,
} from '@boundui/contracts/literals';
import { DENSITY_OPTIONS, DIRECTION_OPTIONS, MOTION_OPTIONS } from '../lib/stage-controls';
import { pick } from './specimens/options';
import {
  ACCENT_CHROMA_RANGE,
  ACCENT_HUE_RANGE,
  ACCENT_STOPS,
  MOTION_FEELS,
  NEUTRAL_BASES,
  RADIUS_PRESETS,
  THEME_PRESETS,
  TYPOGRAPHY_PRESETS,
  compileThemeRecipe,
  hexToAccentRecipe,
  oklchToHex,
  type CompiledThemeRecipe,
  type MotionFeelId,
  type NeutralBaseId,
  type RadiusPresetId,
  type ThemePresetId,
  type ThemePresetSpec,
  type ThemeRecipe,
  type TypographyPresetId,
} from './workspace-brand-skins';
import styles from './WorkspacePreview.module.css';

export type PreviewCanvasTab = 'workspace' | 'forms' | 'charts';

const CANVAS_TAB_OPTIONS: readonly ToggleGroupOption[] = [
  { value: 'workspace', label: 'Workspace' },
  { value: 'forms', label: 'Forms & Controls' },
  { value: 'charts', label: 'Charts & Alerts' },
];

const PREVIEW_THEME_OPTIONS = THEME_MODES.map((mode) => ({
  value: mode,
  label: THEME_META[mode].shortLabel,
}));

const RADIUS_SELECT_OPTIONS = RADIUS_PRESETS.map((r) => ({ value: r.id, label: r.label }));
const TYPOGRAPHY_SELECT_OPTIONS = TYPOGRAPHY_PRESETS.map((t) => ({ value: t.id, label: t.label }));
const MOTION_FEEL_SELECT_OPTIONS = MOTION_FEELS.map((m) => ({ value: m.id, label: m.label }));

const PRESET_SWATCHES: Readonly<Record<ThemePresetId, { neutralHex: string; accentHex: string }>> =
  Object.fromEntries(
    THEME_PRESETS.map((preset) => {
      const compiled = compileThemeRecipe(preset.recipe);
      const neutralHex = oklchToHex(compiled.surfaces.light.subtle);
      const accentHex = oklchToHex(compiled.accents.light.tokens['--bound-action-primary-bg']);
      return [preset.id, { neutralHex, accentHex }];
    }),
  ) as Readonly<Record<ThemePresetId, { neutralHex: string; accentHex: string }>>;

interface CreatePresetStripProps {
  readonly matchedPreset: ThemePresetSpec | undefined;
  readonly onSelectPreset: (preset: ThemePresetSpec) => void;
}

/** Compact single-row starter preset ribbon with dual-tone swatches. */
export function CreatePresetStrip({ matchedPreset, onSelectPreset }: CreatePresetStripProps) {
  return (
    <div className={styles.presetStrip} role="region" aria-label="Starter presets">
      <div className={styles.presetStripTop}>
        <div className={styles.brandPicker}>
          <span className={styles.toolbarLabel} id="create-preset-label">
            Starter presets
          </span>
          <div className={styles.brandButtons} role="group" aria-labelledby="create-preset-label">
            {THEME_PRESETS.map((entry) => {
              const isSelected = matchedPreset?.id === entry.id;
              const swatch = PRESET_SWATCHES[entry.id];
              return (
                <Button
                  key={entry.id}
                  variant={isSelected ? 'primary' : 'secondary'}
                  size="sm"
                  ariaPressed={isSelected}
                  onClick={() => onSelectPreset(entry)}
                >
                  <span className={styles.chipContent}>
                    <span
                      className={styles.presetDot}
                      style={
                        {
                          '--swatch-bg': swatch.neutralHex,
                          '--swatch-accent': swatch.accentHex,
                        } as CSSProperties
                      }
                      aria-hidden="true"
                    />
                    <span>{entry.label}</span>
                  </span>
                </Button>
              );
            })}
          </div>
        </div>
      </div>

      <p className={styles.brandNote}>
        {matchedPreset
          ? matchedPreset.description
          : 'Custom theme. Every combination checks WCAG contrast across all four themes and follows the motion guardrails.'}
      </p>
    </div>
  );
}

interface CreateInspectorRailProps {
  readonly recipe: ThemeRecipe;
  readonly compiled: CompiledThemeRecipe;
  readonly previewTheme: ThemeMode;
  readonly mobileAxesOpen: boolean;
  readonly onChangeRecipe: (patch: Partial<ThemeRecipe>) => void;
}

/** Sticky desktop inspector rail exposing all 6 exported token axes with swatches and brand hex input. */
export function CreateInspectorRail({
  recipe,
  compiled,
  previewTheme,
  mobileAxesOpen,
  onChangeRecipe,
}: CreateInspectorRailProps) {
  const isMono = recipe.accent.mode === 'mono';
  const currentHue = recipe.accent.mode === 'color' ? recipe.accent.hue : 224;
  const currentChroma = recipe.accent.mode === 'color' ? recipe.accent.chroma : 0.14;
  const solvedAccentHex = oklchToHex(
    compiled.accents[previewTheme].tokens['--bound-action-primary-bg'],
  );

  const [hexDraft, setHexDraft] = useState(solvedAccentHex);
  const [hexError, setHexError] = useState<string | undefined>(undefined);
  const [hexFocused, setHexFocused] = useState(false);

  useEffect(() => {
    if (!hexFocused) {
      setHexDraft(solvedAccentHex);
      setHexError(undefined);
    }
  }, [solvedAccentHex, hexFocused]);

  const applyHexValue = (raw: string, commit: boolean) => {
    setHexDraft(raw);
    const trimmed = raw.trim();
    const parsed = hexToAccentRecipe(trimmed);
    if (parsed) {
      setHexError(undefined);
      onChangeRecipe({ accent: parsed });
      return;
    }
    if (commit && trimmed.length > 0) {
      setHexError('Enter a 3- or 6-digit hex color, like #2563eb.');
    } else if (trimmed.length === 0) {
      setHexError(undefined);
    }
  };

  const isStopSelected = (stop: (typeof ACCENT_STOPS)[number]): boolean => {
    if (stop.accent.mode === 'mono') return recipe.accent.mode === 'mono';
    return (
      recipe.accent.mode === 'color' &&
      Math.round(recipe.accent.hue) === stop.accent.hue &&
      Math.abs(recipe.accent.chroma - stop.accent.chroma) < 0.002
    );
  };

  return (
    <aside
      className={styles.inspectorRail}
      data-mobile-open={mobileAxesOpen ? 'true' : 'false'}
      aria-label="Theme recipe controls"
    >
      <div className={styles.railSection}>
        <div className={styles.axisHeader}>
          <span className={styles.axisTitle}>1. Neutral base</span>
          <span className={styles.axisMeta}>4-theme surfaces</span>
        </div>
        <div className={styles.neutralGrid} role="group" aria-label="Neutral base palette">
          {NEUTRAL_BASES.map((base) => {
            const selected = recipe.neutral === base.id;
            return (
              <Button
                key={base.id}
                variant={selected ? 'primary' : 'secondary'}
                size="sm"
                fullWidth
                ariaPressed={selected}
                onClick={() => onChangeRecipe({ neutral: base.id as NeutralBaseId })}
              >
                <span className={styles.chipContent}>
                  <span
                    className={styles.swatchDot}
                    style={{ '--swatch-bg': base.swatchHex } as CSSProperties}
                    aria-hidden="true"
                  />
                  <span>{base.label}</span>
                </span>
              </Button>
            );
          })}
        </div>
      </div>

      <div className={styles.railSection}>
        <div className={styles.axisHeader}>
          <span className={styles.axisTitle}>2. Brand accent</span>
          <span className={styles.axisMeta}>Auto-solved WCAG</span>
        </div>

        <div className={styles.hexRow}>
          <span
            className={styles.hexPreviewSwatch}
            style={{ '--swatch-bg': solvedAccentHex } as CSSProperties}
            aria-hidden="true"
          />
          <div
            className={styles.hexInputWrap}
            onFocus={() => setHexFocused(true)}
            onBlur={() => {
              setHexFocused(false);
              if (hexDraft.trim() === '') {
                setHexDraft(solvedAccentHex);
                setHexError(undefined);
              } else {
                applyHexValue(hexDraft, true);
              }
            }}
          >
            <Field error={hexError}>
              <Input
                label="Brand hex"
                labelHidden
                placeholder="#2563eb"
                value={hexDraft}
                onValueChange={(value) => applyHexValue(value, false)}
              />
            </Field>
          </div>
        </div>

        <div className={styles.accentGrid} role="group" aria-label="Curated accent stops">
          {ACCENT_STOPS.map((stop) => {
            const selected = isStopSelected(stop);
            return (
              <Button
                key={stop.id}
                variant={selected ? 'primary' : 'secondary'}
                size="sm"
                fullWidth
                ariaPressed={selected}
                onClick={() => onChangeRecipe({ accent: stop.accent })}
              >
                <span className={styles.chipContent}>
                  <span
                    className={styles.swatchDot}
                    style={{ '--swatch-bg': stop.swatchHex } as CSSProperties}
                    aria-hidden="true"
                  />
                  <span>{stop.label}</span>
                </span>
              </Button>
            );
          })}
        </div>

        {!isMono ? (
          <div className={styles.railSliders}>
            <Slider
              label="Accent hue"
              min={ACCENT_HUE_RANGE.min}
              max={ACCENT_HUE_RANGE.max}
              step={ACCENT_HUE_RANGE.step}
              value={currentHue}
              formatValue={(v) => `${Math.round(v)}°`}
              onValueChange={(hue) =>
                onChangeRecipe({ accent: { mode: 'color', hue, chroma: currentChroma } })
              }
            />
            <Slider
              label="Accent chroma"
              min={ACCENT_CHROMA_RANGE.min}
              max={ACCENT_CHROMA_RANGE.max}
              step={ACCENT_CHROMA_RANGE.step}
              value={currentChroma}
              formatValue={(v) => v.toFixed(3)}
              onValueChange={(chroma) =>
                onChangeRecipe({ accent: { mode: 'color', hue: currentHue, chroma } })
              }
            />
          </div>
        ) : (
          <p className={styles.monoHint}>
            Monochrome CTA active. Pick a color stop or paste a #hex color above for hue and chroma
            sliders.
          </p>
        )}

        <div className={styles.proofBlock} aria-label="Four-theme WCAG contrast proof status">
          <div className={styles.proofHeaderRow}>
            <Badge tone={compiled.allThemesPassContrast ? 'success' : 'danger'}>
              {compiled.allThemesPassContrast ? 'All 4 themes pass WCAG' : 'Contrast warning'}
            </Badge>
          </div>
          <div className={styles.proofGrid}>
            {THEME_MODES.map((mode) => {
              const solved = compiled.accents[mode];
              return (
                <span key={mode} className={styles.proofChip}>
                  <strong>{THEME_META[mode].shortLabel}</strong>
                  <span>
                    {solved.primaryContrast.toFixed(1)}:1 ({solved.primaryGrade})
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <div className={styles.railSection}>
        <Select
          label="3. Corner radius"
          options={RADIUS_SELECT_OPTIONS}
          value={recipe.radius}
          onValueChange={(value) => onChangeRecipe({ radius: value as RadiusPresetId })}
        />
        <div className={styles.motionSelectCol}>
          <Select
            label="4. Typography"
            options={TYPOGRAPHY_SELECT_OPTIONS}
            value={recipe.typography}
            onValueChange={(value) => onChangeRecipe({ typography: value as TypographyPresetId })}
          />
          {recipe.typography !== 'system' ? (
            <p className={styles.axisHelper}>
              Uses{' '}
              <Link href="https://boundtype.dev" external>
                Bound Type
              </Link>{' '}
              (free zero-reflow fonts; falls back to system UI).
            </p>
          ) : null}
        </div>
        <div className={styles.motionSelectCol}>
          <Select
            label="5. Motion feel"
            options={MOTION_FEEL_SELECT_OPTIONS}
            value={recipe.motionFeel}
            onValueChange={(value) => onChangeRecipe({ motionFeel: value as MotionFeelId })}
          />
          <p className={styles.axisHelper}>
            Need custom springs?{' '}
            <Link href={`/motion/?preset=${recipe.motionFeel}`}>Tune in Motion</Link>
          </p>
        </div>
        <div className={styles.stackedToggle}>
          <span className={styles.stackedToggleLabel} aria-hidden="true">
            6. Density
          </span>
          <ToggleGroup
            label="6. Density"
            size="sm"
            options={DENSITY_OPTIONS}
            value={recipe.density}
            onValueChange={pick(DENSITY_MODES, (density: DensityMode) =>
              onChangeRecipe({ density }),
            )}
          />
        </div>
      </div>
    </aside>
  );
}

interface WorkspacePreviewFrameBarProps {
  readonly activeTab: PreviewCanvasTab;
  readonly previewTheme: ThemeMode;
  readonly dir: Direction;
  readonly motion: MotionMode;
  readonly onSelectTab: (tab: PreviewCanvasTab) => void;
  readonly onSelectTheme: (theme: ThemeMode) => void;
  readonly onSelectDir: (dir: Direction) => void;
  readonly onSelectMotion: (motion: MotionMode) => void;
}

/** Preview-window chrome bar switching live canvas views and ThemeProvider runtime axes. */
export function WorkspacePreviewFrameBar({
  activeTab,
  previewTheme,
  dir,
  motion,
  onSelectTab,
  onSelectTheme,
  onSelectDir,
  onSelectMotion,
}: WorkspacePreviewFrameBarProps) {
  return (
    <div className={styles.previewFrameBar} role="region" aria-label="Preview canvas controls">
      <div className={styles.previewTabsWrap}>
        <ToggleGroup
          label="Preview view"
          size="sm"
          options={CANVAS_TAB_OPTIONS}
          value={activeTab}
          onValueChange={(value) => {
            if (value === 'workspace' || value === 'forms' || value === 'charts') {
              onSelectTab(value);
            }
          }}
        />
      </div>

      <div className={styles.previewAxesGroup}>
        <div className={styles.previewThemeSelect}>
          <Select
            label="Preview theme"
            labelHidden
            options={PREVIEW_THEME_OPTIONS}
            value={previewTheme}
            onValueChange={pick(THEME_MODES, onSelectTheme)}
          />
        </div>
        <ToggleGroup
          label="Direction"
          size="sm"
          options={DIRECTION_OPTIONS}
          value={dir}
          onValueChange={pick(DIRECTIONS, onSelectDir)}
        />
        <ToggleGroup
          label="Motion mode"
          size="sm"
          options={MOTION_OPTIONS}
          value={motion}
          onValueChange={pick(MOTION_MODES, onSelectMotion)}
        />
      </div>
    </div>
  );
}
