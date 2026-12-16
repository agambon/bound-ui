import type {
  ControlSize,
  SkeletonLines,
  SkeletonShape,
  SkeletonWidth,
} from '@boundui/contracts/literals';
import a11y from '../../styles/a11y.module.css';
import { cx } from '../shared/cx';
import styles from './Skeleton.module.css';

export interface SkeletonProps {
  shape?: SkeletonShape | undefined;
  size?: ControlSize | undefined;
  width?: SkeletonWidth | undefined;
  lines?: SkeletonLines | undefined;
  animated?: boolean | undefined;
  label?: string | undefined;
}

const WIDTH_CLASS: Readonly<Record<SkeletonWidth, string | undefined>> = {
  quarter: styles.widthQuarter,
  half: styles.widthHalf,
  'three-quarters': styles.widthThreeQuarters,
  full: styles.widthFull,
};

export function Skeleton({
  shape = 'text',
  size = 'md',
  width = 'full',
  lines = 1,
  animated = true,
  label,
}: SkeletonProps) {
  const hasLabel = label !== undefined && label.trim().length > 0;
  const isMultiLine = shape === 'text' && lines > 1;
  const widthClass = shape === 'circle' ? undefined : WIDTH_CLASS[width];

  const visual = isMultiLine ? (
    <div aria-hidden="true" className={cx(styles.stack, widthClass)}>
      {Array.from({ length: lines }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className={cx(
            styles.skeleton,
            styles.text,
            styles[size],
            index === lines - 1 ? styles.lastLine : styles.widthFull,
            animated && styles.animated,
          )}
        />
      ))}
    </div>
  ) : (
    <div
      aria-hidden="true"
      className={cx(
        styles.skeleton,
        styles[shape],
        styles[size],
        widthClass,
        animated && styles.animated,
      )}
    />
  );

  if (hasLabel) {
    return (
      <div
        role="status"
        className={cx(styles.status, shape === 'circle' ? styles.statusInline : styles.statusBlock)}
      >
        {visual}
        <span className={a11y.srOnly}>{label}</span>
      </div>
    );
  }

  return visual;
}
