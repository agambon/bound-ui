import { WorkspacePreview } from './WorkspacePreview';
import styles from './DemoPage.module.css';

export function CreatePage() {
  return (
    <div className={styles.page}>
      <WorkspacePreview />
    </div>
  );
}
