import { Button, ToggleGroup, type ToggleGroupOption } from '@boundui/ui';
import {
  DENSITY_MODES,
  DIRECTIONS,
  MOTION_MODES,
  type DensityMode,
  type Direction,
  type MotionMode,
} from '@boundui/contracts/literals';
import { DENSITY_OPTIONS, DIRECTION_OPTIONS, MOTION_OPTIONS } from '../lib/stage-controls';
import { pick } from './specimens/options';
import {
  EXAMPLE_BRANDS,
  type ExampleBrandId,
  type ExampleBrandSpec,
} from './workspace-brand-skins';
import styles from './WorkspacePreview.module.css';

function StageToggle({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly ToggleGroupOption[];
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className={styles.toolbarItem}>
      <span className={styles.toolbarLabel} aria-hidden="true">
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
  readonly brand: ExampleBrandId;
  readonly activeBrand: ExampleBrandSpec;
  readonly density: DensityMode;
  readonly dir: Direction;
  readonly motion: MotionMode;
  readonly onSelectBrand: (next: ExampleBrandId) => void;
  readonly onSelectDensity: (next: DensityMode) => void;
  readonly onSelectDir: (next: Direction) => void;
  readonly onSelectMotion: (next: MotionMode) => void;
  readonly onInspectTokens: () => void;
}

export function WorkspaceStageToolbar({
  brand,
  activeBrand,
  density,
  dir,
  motion,
  onSelectBrand,
  onSelectDensity,
  onSelectDir,
  onSelectMotion,
  onInspectTokens,
}: WorkspaceStageToolbarProps) {
  return (
    <div className={styles.stageToolbar} role="region" aria-label="Demo workspace controls">
      <div className={styles.brandRow}>
        <div className={styles.brandPicker}>
          <span className={styles.toolbarLabel} id="demo-example-brand-label">
            Example brand
          </span>
          <div
            className={styles.brandButtons}
            role="group"
            aria-labelledby="demo-example-brand-label"
          >
            {EXAMPLE_BRANDS.map((entry) => {
              const isSelected = entry.id === brand;
              return (
                <Button
                  key={entry.id}
                  variant={isSelected ? 'primary' : 'secondary'}
                  size="sm"
                  ariaPressed={isSelected}
                  onClick={() => onSelectBrand(entry.id)}
                >
                  {entry.label}
                </Button>
              );
            })}
          </div>
        </div>
        <div className={styles.brandMetaRow}>
          <p className={styles.brandNote}>{activeBrand.description}</p>
          <div className={styles.brandProofCluster}>
            <span className={styles.proofText}>
              0 CSS edits · AA/AAA (4 themes) · {activeBrand.motionLabel}
            </span>
            <Button variant="secondary" size="sm" onClick={onInspectTokens}>
              Inspect brand tokens
            </Button>
          </div>
        </div>
      </div>
      <div className={styles.axesRow}>
        <div className={styles.toolbarGroup}>
          <StageToggle
            label="Density"
            options={DENSITY_OPTIONS}
            value={density}
            onChange={pick(DENSITY_MODES, onSelectDensity)}
          />
          <StageToggle
            label="Direction"
            options={DIRECTION_OPTIONS}
            value={dir}
            onChange={pick(DIRECTIONS, onSelectDir)}
          />
          <StageToggle
            label="Motion"
            options={MOTION_OPTIONS}
            value={motion}
            onChange={pick(MOTION_MODES, onSelectMotion)}
          />
        </div>
        <p className={styles.toolbarNote}>
          Color scheme, contrast, and toast notifications follow the site bar.
        </p>
      </div>
    </div>
  );
}
