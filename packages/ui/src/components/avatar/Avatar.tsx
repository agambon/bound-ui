import { Avatar as BaseAvatar } from '@base-ui/react/avatar';
import type { ControlSize } from '@boundui/contracts/literals';
import { cx } from '../shared/cx';
import styles from './Avatar.module.css';

export interface AvatarProps {
  name: string;
  src?: string | undefined;
  size?: ControlSize | undefined;
  decorative?: boolean | undefined;
}

/** Extracts 1 to 2 deterministic uppercase initials from a display name. */
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  if (first === undefined) return '';
  const firstChar = Array.from(first)[0] ?? '';
  if (parts.length === 1) return firstChar.toUpperCase();
  const last = parts[parts.length - 1] ?? '';
  const lastChar = Array.from(last)[0] ?? '';
  return `${firstChar}${lastChar}`.toUpperCase();
}

export function Avatar({ name, src, size = 'md', decorative = false }: AvatarProps) {
  const initials = getInitials(name);

  return (
    <BaseAvatar.Root
      className={cx(styles.avatar, styles[size])}
      aria-hidden={decorative || undefined}
    >
      {src ? (
        <BaseAvatar.Image className={styles.image} src={src} alt={decorative ? '' : name} />
      ) : null}
      <BaseAvatar.Fallback
        className={styles.fallback}
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : name}
      >
        <span aria-hidden="true">{initials}</span>
      </BaseAvatar.Fallback>
    </BaseAvatar.Root>
  );
}
