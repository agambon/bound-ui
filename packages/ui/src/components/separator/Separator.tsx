import { Separator as BaseSeparator } from '@base-ui/react/separator';
import type { Orientation } from '@boundui/contracts/literals';
import { cx } from '../shared/cx';
import styles from './Separator.module.css';

export interface SeparatorProps {
  orientation?: Orientation | undefined;
  decorative?: boolean | undefined;
}

export function Separator({ orientation = 'horizontal', decorative = false }: SeparatorProps) {
  const className = cx(styles.separator, styles[orientation]);

  if (decorative) {
    return (
      <BaseSeparator
        orientation={orientation}
        className={className}
        role="none"
        aria-orientation={undefined}
      />
    );
  }

  return <BaseSeparator orientation={orientation} className={className} />;
}
