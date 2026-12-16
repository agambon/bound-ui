import { useState } from 'react';
import { Badge, Button, Select, Slider, ToggleGroup, type ToggleGroupOption } from '@boundui/ui';
import {
  DENSITY_MODES,
  DIRECTIONS,
  MOTION_MODES,
  THEME_META,
  THEME_MODES,
  type DensityMode,
  type Direction,
  type MotionMode,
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
  type CompiledThemeRecipe,
  type DemoLayoutOptions,
  type MotionFeelId,
  type NeutralBaseId,
  type RadiusPresetId,
  type ThemePresetSpec,
  type ThemeRecipe,
  type TypographyPresetId,
  type WorkspaceRailStyle,
} from './workspace-brand-skins';
import styles from './WorkspacePreview.module.css';

const RAIL_OPTIONS: readonly ToggleGroupOption[] = [
  { value: 'panel', label: 'Panel' },
  { value: 'floating', label: 'Floating' },
  { value: 'inverted', label: 'Inverted' },
];

const QUOTA_CARD_OPTIONS: readonly ToggleGroupOption[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'inverted', label: 'Inverted card' },
];

const RADIUS_SELECT_OPTIONS = RADIUS_PRESETS.map((r) => ({ value: r.id, label: r.label }));
const TYPOGRAPHY_SELECT_OPTIONS = TYPOGRAPHY_PRESETS.map((t) => ({ value: t.id, label: t.label }));
const MOTION_FEEL_SELECT_OPTIONS = MOTION_FEELS.map((m) => ({ value: m.id, label: m.label }));

function StageToggle({
  label,
  options,
  value,
  onChange,
  stacked = false,
}: {
  label: string;
  options: readonly ToggleGroupOption[];
  value: string;
  onChange: (next: string) => void;
  stacked?: boolean;
}) {
  return (
    <div className={stacked ? styles.stackedToggle : styles.toolbarItem}>
      <span
        className={stacked ? styles.stackedToggleLabel : styles.toolbarLabel}
        aria-hidden="true"
      >
        {label}
      </span>
      <ToggleGroup
        label={label}
        size="sm"
        options={options}
        value={value}
        onValueChange={onChange}
      />
    </div>
  );
}

interface WorkspaceStageToolbarProps {
  readonly recipe: ThemeRecipe;
  readonly compiled: CompiledThemeRecipe;
  readonly matchedPreset: ThemePresetSpec | undefined;
  readonly isDefaultRecipe: boolean;
  readonly onSelectPreset: (preset: ThemePresetSpec) => void;
  readonly onChangeRecipe: (patch: Partial<ThemeRecipe>) => void;
  readonly onReset: () => void;
  readonly onCopyLink: () => void;
  readonly onExportTokens: () => void;
}

export function WorkspaceStageToolbar({
  recipe,
  compiled,
  matchedPreset,
  isDefaultRecipe,
  onSelectPreset,
  onChangeRecipe,
  onReset,
  onCopyLink,
  onExportTokens,
}: WorkspaceStageToolbarProps) {
  const [mobileAxesOpen, setMobileAxesOpen] = useState(false);
  const isMono = recipe.accent.mode === 'mono';
  const currentHue = recipe.accent.mode === 'color' ? recipe.accent.hue : 224;
  const currentChroma = recipe.accent.mode === 'color' ? recipe.accent.chroma : 0.14;

  const isStopSelected = (stop: (typeof ACCENT_STOPS)[number]): boolean => {
    if (stop.accent.mode === 'mono') return recipe.accent.mode === 'mono';
    return (
      recipe.accent.mode === 'color' &&
      Math.round(recipe.accent.hue) === stop.accent.hue &&
      Math.abs(recipe.accent.chroma - stop.accent.chroma) < 0.002
    );
  };

  return (
    <div className={styles.stageToolbar} role="region" aria-label="Theme recipe controls">
      <div className={styles.brandRow}>
        <div className={styles.recipeCardHeading}>
          <span className={styles.axisTitle}>
            Theme recipe (exported to <code>bound.theme.json</code>)
          </span>
          <div className={styles.mobileAxesToggle}>
            <Button
              variant="secondary"
              size="sm"
              ariaPressed={mobileAxesOpen}
              onClick={() => setMobileAxesOpen((open) => !open)}
            >
              {mobileAxesOpen ? 'Hide token controls' : 'Customize tokens'}
            </Button>
          </div>
        </div>
        <div className={styles.presetHeaderRow}>
          <div className={styles.brandPicker}>
            <span className={styles.toolbarLabel} id="create-preset-label">
              Starter presets
            </span>
            <div className={styles.brandButtons} role="group" aria-labelledby="create-preset-label">
              {THEME_PRESETS.map((entry) => {
                const isSelected = matchedPreset?.id === entry.id;
                return (
                  <Button
                    key={entry.id}
                    variant={isSelected ? 'primary' : 'secondary'}
                    size="sm"
                    ariaPressed={isSelected}
                    onClick={() => onSelectPreset(entry)}
                  >
                    {entry.label}
                  </Button>
                );
              })}
            </div>
          </div>
          <div className={styles.workbenchActionRow}>
            {!isDefaultRecipe ? (
              <Button variant="ghost" size="sm" onClick={onReset}>
                Reset
              </Button>
            ) : null}
            <Button variant="secondary" size="sm" onClick={onCopyLink}>
              Copy preset link
            </Button>
            <Button variant="primary" size="sm" onClick={onExportTokens}>
              Export theme
            </Button>
          </div>
        </div>
        <p className={styles.brandNote}>
          {matchedPreset
            ? matchedPreset.description
            : 'Custom theme. Every combination checks WCAG contrast across all four themes and follows the motion guardrails.'}
        </p>
      </div>

      <div
        className={styles.recipeGrid}
        data-mobile-open={mobileAxesOpen ? 'true' : 'false'}
        role="region"
        aria-label="Theme recipe axes (tokens)"
      >
        <div className={styles.recipeSection}>
          <div className={styles.axisHeader}>
            <span className={styles.axisTitle}>1. Neutral base</span>
            <span className={styles.axisMeta}>Surfaces, borders, and text across 4 themes</span>
          </div>
          <div className={styles.chipRow} role="group" aria-label="Neutral base palette">
            {NEUTRAL_BASES.map((base) => {
              const selected = recipe.neutral === base.id;
              return (
                <Button
                  key={base.id}
                  variant={selected ? 'primary' : 'secondary'}
                  size="sm"
                  ariaPressed={selected}
                  onClick={() => onChangeRecipe({ neutral: base.id as NeutralBaseId })}
                >
                  {base.label}
                </Button>
              );
            })}
          </div>
        </div>

        <div className={styles.recipeSection}>
          <div className={styles.axisHeader}>
            <span className={styles.axisTitle}>2. Brand accent</span>
            <span className={styles.axisMeta}>
              10 curated stops or continuous OKLCH sliders (auto-solved for WCAG AA/AAA)
            </span>
          </div>
          <div className={styles.chipRow} role="group" aria-label="Curated accent stops">
            {ACCENT_STOPS.map((stop) => {
              const selected = isStopSelected(stop);
              return (
                <Button
                  key={stop.id}
                  variant={selected ? 'primary' : 'secondary'}
                  size="sm"
                  ariaPressed={selected}
                  onClick={() => onChangeRecipe({ accent: stop.accent })}
                >
                  {stop.label}
                </Button>
              );
            })}
          </div>
          {!isMono ? (
            <div className={styles.sliderPair}>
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
              Monochrome accent active: dark primary buttons on light surfaces and light primary
              buttons on dark surfaces. Pick any color stop above to return to hue and chroma
              sliders.
            </p>
          )}
          <div className={styles.proofStrip} aria-label="Four-theme WCAG contrast proof status">
            <Badge tone={compiled.allThemesPassContrast ? 'success' : 'danger'}>
              {compiled.allThemesPassContrast ? 'All 4 themes pass WCAG' : 'Contrast warning'}
            </Badge>
            {THEME_MODES.map((mode) => {
              const solved = compiled.accents[mode];
              return (
                <span key={mode} className={styles.proofChip}>
                  <strong>{THEME_META[mode].shortLabel}</strong> {solved.primaryContrast.toFixed(1)}
                  :1 ({solved.primaryGrade})
                </span>
              );
            })}
          </div>
        </div>

        <div className={styles.selectRow}>
          <Select
            label="3. Corner radius"
            options={RADIUS_SELECT_OPTIONS}
            value={recipe.radius}
            onValueChange={(value) => onChangeRecipe({ radius: value as RadiusPresetId })}
          />
          <Select
            label="4. Typography"
            options={TYPOGRAPHY_SELECT_OPTIONS}
            value={recipe.typography}
            onValueChange={(value) => onChangeRecipe({ typography: value as TypographyPresetId })}
          />
          <Select
            label="5. Motion feel"
            options={MOTION_FEEL_SELECT_OPTIONS}
            value={recipe.motionFeel}
            onValueChange={(value) => onChangeRecipe({ motionFeel: value as MotionFeelId })}
          />
          <StageToggle
            label="6. Density"
            stacked
            options={DENSITY_OPTIONS}
            value={recipe.density}
            onChange={pick(DENSITY_MODES, (density: DensityMode) => onChangeRecipe({ density }))}
          />
        </div>
      </div>
    </div>
  );
}

interface WorkspacePreviewOptionsBarProps {
  readonly layout: DemoLayoutOptions;
  readonly dir: Direction;
  readonly motion: MotionMode;
  readonly onChangeLayout: (patch: Partial<DemoLayoutOptions>) => void;
  readonly onSelectDir: (next: Direction) => void;
  readonly onSelectMotion: (next: MotionMode) => void;
}

/** Docked above the live workspace frame to separate preview-only options from exported theme tokens. */
export function WorkspacePreviewOptionsBar({
  layout,
  dir,
  motion,
  onChangeLayout,
  onSelectDir,
  onSelectMotion,
}: WorkspacePreviewOptionsBarProps) {
  return (
    <div
      className={styles.previewOptionsBar}
      role="region"
      aria-label="Preview options (not exported)"
    >
      <div className={styles.layoutHeader}>
        <span className={styles.axisTitle}>Preview options (not exported)</span>
        <span className={styles.toolbarNote}>
          Preview how your theme behaves with different layouts, RTL, and reduced motion. These
          options stay in your app code.
        </span>
      </div>
      <div className={styles.toolbarGroup}>
        <StageToggle
          label="Sidebar"
          options={RAIL_OPTIONS}
          value={layout.railStyle}
          onChange={(next) => onChangeLayout({ railStyle: next as WorkspaceRailStyle })}
        />
        <StageToggle
          label="Quota card"
          options={QUOTA_CARD_OPTIONS}
          value={layout.hybridAccentCard ? 'inverted' : 'standard'}
          onChange={(next) => onChangeLayout({ hybridAccentCard: next === 'inverted' })}
        />
        <StageToggle
          label="Direction"
          options={DIRECTION_OPTIONS}
          value={dir}
          onChange={pick(DIRECTIONS, onSelectDir)}
        />
        <StageToggle
          label="Motion mode"
          options={MOTION_OPTIONS}
          value={motion}
          onChange={pick(MOTION_MODES, onSelectMotion)}
        />
      </div>
    </div>
  );
}
