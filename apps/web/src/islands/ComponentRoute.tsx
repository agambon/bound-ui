import type { ReactNode } from 'react';
import type { ComponentId } from '@boundui/contracts/literals';
import { AppShell } from '../components/AppShell';
import { ComponentWorkbench } from '../components/ComponentWorkbench';
import type { ShellData } from '../lib/shell';
import styles from '../styles/ComponentPage.module.css';

interface ComponentRouteProps {
  shell: ShellData;
  componentId: ComponentId;
  supportsDensity: boolean;
  supportsMotion: boolean;
  /** Static Astro slots: the catalog rail, the page header, and the contract reference. */
  rail?: ReactNode;
  header?: ReactNode;
  children?: ReactNode;
}

export default function ComponentRoute({
  shell,
  componentId,
  supportsDensity,
  supportsMotion,
  rail,
  header,
  children,
}: ComponentRouteProps) {
  return (
    <AppShell shell={shell}>
      <div className={styles.page}>
        {rail}
        <div className={styles.content}>
          {header}
          <ComponentWorkbench
            id={componentId}
            supportsDensity={supportsDensity}
            supportsMotion={supportsMotion}
          />
          {children}
        </div>
      </div>
    </AppShell>
  );
}
