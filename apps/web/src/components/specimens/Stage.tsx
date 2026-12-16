import { createContext, use, type ReactNode } from 'react';
import { ThemeProvider } from '@boundui/ui';
import type { Direction } from '@boundui/contracts/literals';
import type { ColorScheme, ContrastMode, DensityMode } from '@boundui/tokens';
import styles from './Specimens.module.css';

interface SpecimenEnvironment {
  readonly theme: ColorScheme;
  readonly contrast: ContrastMode;
  readonly density: DensityMode;
  readonly dir: Direction;
}

export const SpecimenContext = createContext<SpecimenEnvironment>({
  theme: 'light',
  contrast: 'standard',
  density: 'comfortable',
  dir: 'ltr',
});

/** Scoped preview surface: the specimen and its portaled popups take the playground's theme. */
export function Stage({ children, label }: { children: ReactNode; label: string }) {
  const { theme, contrast, density, dir } = use(SpecimenContext);
  return (
    <ThemeProvider scoped theme={theme} contrast={contrast} density={density} dir={dir}>
      <div className={styles.stage} role="group" aria-label={label}>
        {children}
      </div>
    </ThemeProvider>
  );
}

/** Row of specimen-specific controls, rendered in the page theme above the stage. */
export function Controls({ children }: { children: ReactNode }) {
  return <div className={styles.controls}>{children}</div>;
}

export function Readout({ children }: { children: ReactNode }) {
  return (
    <p className={styles.readout} role="status">
      {children}
    </p>
  );
}
