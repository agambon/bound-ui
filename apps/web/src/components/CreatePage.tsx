import { WorkspacePreview } from './WorkspacePreview';
import styles from './DemoPage.module.css';

export function CreatePage() {
  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headIntro}>
          <h1 className={styles.title}>Create a Bound UI theme</h1>
          <p className={styles.lead}>
            Compose neutral surfaces, OKLCH brand accents, corner radius, typography, density, and
            spring motion on one live workspace built from locked <code>@boundui/ui</code>{' '}
            components. Every combination checks WCAG contrast across all four themes and exports to{' '}
            <code>bound.theme.json</code> or <code>tokens.css</code>.
          </p>
        </div>
      </header>
      <WorkspacePreview />
    </div>
  );
}
