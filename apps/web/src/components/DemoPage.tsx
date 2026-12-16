import { WorkspacePreview } from './WorkspacePreview';
import styles from './DemoPage.module.css';

export function DemoPage() {
  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headIntro}>
          <h1 className={styles.title}>Demo workspace</h1>
          <p className={styles.lead}>
            One composed app built from locked <code>@boundui/ui</code> components. Switch example
            brands to see how swapping token variables and nesting ThemeProvider zones reshapes
            surfaces, typography, micro-charts, and spring motion with zero component CSS edits.
          </p>
        </div>
      </header>
      <WorkspacePreview />
    </div>
  );
}
