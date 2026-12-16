import { useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Progress,
  Separator,
  Skeleton,
  Spinner,
  Switch,
  ToggleGroup,
  useToast,
} from '@boundui/ui';
import {
  CARD_PADDINGS,
  CARD_SURFACES,
  ORIENTATIONS,
  PROGRESS_TONES,
  SIZES,
  SKELETON_SHAPES,
  SKELETON_WIDTHS,
  type CardPadding,
  type CardSurface,
  type ControlSize,
  type Orientation,
  type ProgressTone,
  type SkeletonLines,
  type SkeletonShape,
  type SkeletonWidth,
} from '@boundui/contracts/literals';
import { Icon } from '../Icon';
import { MANIFEST, TOKENS } from '../../lib/tokens';
import { options, pick } from './options';
import { Controls, Stage } from './Stage';
import styles from './Specimens.module.css';

const PROGRESS_STEPS = [25, 65, 100] as const;

const AVATAR_NAMES = ['Jordan Avery', 'Bound UI', 'Mina Sato'] as const;

const SKELETON_WIDTH_OPTIONS = [
  { value: 'quarter', label: '25%' },
  { value: 'half', label: '50%' },
  { value: 'three-quarters', label: '75%' },
  { value: 'full', label: '100%' },
] as const;

const SPECIMEN_SKELETON_LINES: readonly SkeletonLines[] = [1, 2, 3, 4];

const SKELETON_LINE_OPTIONS = SPECIMEN_SKELETON_LINES.map((count) => ({
  value: String(count),
  label: String(count),
}));

export function ProgressSpecimen() {
  const [tone, setTone] = useState<ProgressTone>('default');
  const [indeterminate, setIndeterminate] = useState(false);
  const [value, setValue] = useState(65);

  return (
    <>
      <Controls>
        <ToggleGroup
          label="Tone"
          size="sm"
          options={options(PROGRESS_TONES)}
          value={tone}
          onValueChange={pick(PROGRESS_TONES, setTone)}
        />
        <Switch label="Indeterminate" checked={indeterminate} onCheckedChange={setIndeterminate} />
      </Controls>
      <Stage label="Progress specimen">
        <div className={styles.formColumn}>
          <Progress
            label="Contrast verification"
            value={indeterminate ? null : value}
            tone={tone}
          />
          {!indeterminate ? (
            <div className={styles.controls}>
              {PROGRESS_STEPS.map((step) => (
                <Button
                  key={step}
                  variant={value === step ? 'primary' : 'secondary'}
                  size="sm"
                  ariaPressed={value === step}
                  onClick={() => setValue(step)}
                >
                  {`${step}%`}
                </Button>
              ))}
            </div>
          ) : null}
        </div>
      </Stage>
    </>
  );
}

export function SpinnerSpecimen() {
  const [size, setSize] = useState<ControlSize>('md');
  const [hideLabel, setHideLabel] = useState(false);

  return (
    <>
      <Controls>
        <ToggleGroup
          label="Size"
          size="sm"
          options={options(SIZES)}
          value={size}
          onValueChange={pick(SIZES, setSize)}
        />
        <Switch label="Hide label" checked={hideLabel} onCheckedChange={setHideLabel} />
      </Controls>
      <Stage label="Spinner specimen">
        <Spinner label="Checking contrast pairs" size={size} labelHidden={hideLabel} />
      </Stage>
    </>
  );
}

export function SkeletonSpecimen() {
  const [shape, setShape] = useState<SkeletonShape>('text');
  const [size, setSize] = useState<ControlSize>('md');
  const [width, setWidth] = useState<SkeletonWidth>('full');
  const [lines, setLines] = useState<SkeletonLines>(3);
  const [animated, setAnimated] = useState(true);

  return (
    <>
      <Controls>
        <div className={styles.controlGroup}>
          <span className={styles.controlLabel} aria-hidden="true">
            Shape
          </span>
          <ToggleGroup
            label="Shape"
            size="sm"
            options={options(SKELETON_SHAPES)}
            value={shape}
            onValueChange={pick(SKELETON_SHAPES, setShape)}
          />
        </div>
        <div className={styles.controlGroup}>
          <span className={styles.controlLabel} aria-hidden="true">
            Size
          </span>
          <ToggleGroup
            label="Size"
            size="sm"
            options={options(SIZES)}
            value={size}
            onValueChange={pick(SIZES, setSize)}
          />
        </div>
        {shape !== 'circle' ? (
          <div className={styles.controlGroup}>
            <span className={styles.controlLabel} aria-hidden="true">
              Width
            </span>
            <ToggleGroup
              label="Width"
              size="sm"
              options={SKELETON_WIDTH_OPTIONS}
              value={width}
              onValueChange={pick(SKELETON_WIDTHS, setWidth)}
            />
          </div>
        ) : null}
        {shape === 'text' ? (
          <div className={styles.controlGroup}>
            <span className={styles.controlLabel} aria-hidden="true">
              Lines
            </span>
            <ToggleGroup
              label="Lines"
              size="sm"
              options={SKELETON_LINE_OPTIONS}
              value={String(lines)}
              onValueChange={(value) => {
                const match = SPECIMEN_SKELETON_LINES.find((count) => String(count) === value);
                if (match) setLines(match);
              }}
            />
          </div>
        ) : null}
        <Switch label="Animated" checked={animated} onCheckedChange={setAnimated} />
      </Controls>
      <Stage label="Skeleton specimen">
        {shape === 'circle' ? (
          <Skeleton shape="circle" size={size} animated={animated} />
        ) : (
          <div className={styles.fill}>
            <Skeleton
              shape={shape}
              size={size}
              width={width}
              lines={shape === 'text' ? lines : undefined}
              animated={animated}
            />
          </div>
        )}
      </Stage>
    </>
  );
}

export function AvatarSpecimen() {
  const [size, setSize] = useState<ControlSize>('md');
  const [decorative, setDecorative] = useState(false);

  return (
    <>
      <Controls>
        <ToggleGroup
          label="Size"
          size="sm"
          options={options(SIZES)}
          value={size}
          onValueChange={pick(SIZES, setSize)}
        />
        <Switch label="Decorative" checked={decorative} onCheckedChange={setDecorative} />
      </Controls>
      <Stage label="Avatar specimen">
        {AVATAR_NAMES.map((name) => (
          <Avatar key={name} name={name} size={size} decorative={decorative} />
        ))}
      </Stage>
    </>
  );
}

export function CardSpecimen() {
  const { toast } = useToast();
  const [surface, setSurface] = useState<CardSurface>('elevated');
  const [padding, setPadding] = useState<CardPadding>('md');
  const [showMeta, setShowMeta] = useState(true);

  return (
    <>
      <Controls>
        <ToggleGroup
          label="Surface"
          size="sm"
          options={options(CARD_SURFACES)}
          value={surface}
          onValueChange={pick(CARD_SURFACES, setSurface)}
        />
        <ToggleGroup
          label="Padding"
          size="sm"
          options={options(CARD_PADDINGS)}
          value={padding}
          onValueChange={pick(CARD_PADDINGS, setPadding)}
        />
        <Switch label="Eyebrow & icon" checked={showMeta} onCheckedChange={setShowMeta} />
      </Controls>
      <Stage label="Card specimen">
        <div className={styles.formColumn}>
          <div>
            <Card
              surface={surface}
              padding={padding}
              eyebrow={showMeta ? 'Verification' : undefined}
              icon={showMeta ? <Icon name="swatches" /> : undefined}
              title="Token build"
              description={`${TOKENS.length} tokens verified across 4 themes.`}
              headerAction={<Badge tone="success">Passing</Badge>}
              footer={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => toast({ title: 'Token build inspected', tone: 'info' })}
                >
                  Inspect
                </Button>
              }
            >
              <dl className={styles.facts}>
                <div>
                  <dt>Contrast</dt>
                  <dd>{`${MANIFEST.contrastPairs.length} pairs checked`}</dd>
                </div>
                <div>
                  <dt>Prefix</dt>
                  <dd>
                    <code>--bound-</code>
                  </dd>
                </div>
              </dl>
            </Card>
          </div>
        </div>
      </Stage>
    </>
  );
}

export function SeparatorSpecimen() {
  const [orientation, setOrientation] = useState<Orientation>('horizontal');

  return (
    <>
      <Controls>
        <ToggleGroup
          label="Orientation"
          size="sm"
          options={options(ORIENTATIONS)}
          value={orientation}
          onValueChange={pick(ORIENTATIONS, setOrientation)}
        />
      </Controls>
      <Stage label="Separator specimen">
        <div className={orientation === 'horizontal' ? styles.formColumn : styles.controls}>
          <span>Protected tokens</span>
          <Separator orientation={orientation} />
          <span>Scoped tokens</span>
        </div>
      </Stage>
    </>
  );
}
