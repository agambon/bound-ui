import { createContext, use, type ReactNode } from 'react';
import type { IconMap, IconName } from '../lib/icon-names';

const IconContext = createContext<IconMap | null>(null);

export function IconProvider({ icons, children }: { icons: IconMap; children: ReactNode }) {
  return <IconContext value={icons}>{children}</IconContext>;
}

/** Decorative 16px Phosphor icon; the accessible name always comes from adjacent text. */
export function Icon({ name }: { name: IconName }) {
  const icons = use(IconContext);
  if (!icons) throw new Error('Icon must render inside IconProvider.');
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 256 256"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: icons[name] }}
    />
  );
}
