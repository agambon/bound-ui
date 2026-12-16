import type { ReactNode } from 'react';
import type { ComponentId } from '@boundui/contracts/literals';
import {
  Alert,
  Button,
  IconButton,
  Link,
  LinkButton,
  Progress,
  Skeleton,
  Spinner,
} from '@boundui/ui';
import { SITE_CONFIG } from '../../../../../site.config';
import { MANIFEST } from '../../lib/tokens';
import { Icon } from '../Icon';
import styles from '../CatalogPreviews.module.css';

const CONTRAST_PAIR_COUNT = MANIFEST.contrastPairs.length;

export const ACTION_PREVIEWS = {
  button: () => (
    <div className={styles.row}>
      <Button variant="primary" size="sm">
        Publish
      </Button>
      <Button variant="secondary" size="sm">
        Cancel
      </Button>
    </div>
  ),

  'icon-button': () => (
    <div className={styles.row}>
      <IconButton label="Copy token" variant="secondary" size="sm" icon={<Icon name="copy" />} />
      <IconButton
        label="Download JSON"
        variant="secondary"
        size="sm"
        icon={<Icon name="download" />}
      />
      <IconButton label="Filter" variant="ghost" size="sm" icon={<Icon name="filters" />} />
    </div>
  ),

  link: () => (
    <div className={styles.linkRow}>
      <Link href="/tokens/">Inspect tokens</Link>
      <Link href={SITE_CONFIG.origin} external>
        Spec
      </Link>
    </div>
  ),

  'link-button': () => (
    <div className={styles.row}>
      <LinkButton href="/checker/" variant="primary" size="sm">
        Open checker
      </LinkButton>
      <LinkButton href="/docs/" variant="secondary" size="sm">
        Docs
      </LinkButton>
    </div>
  ),

  alert: () => (
    <div className={styles.fill}>
      <Alert tone="success" title="All checks passed">
        {`${CONTRAST_PAIR_COUNT} contrast pairs verified.`}
      </Alert>
    </div>
  ),

  toast: () => (
    <div className={styles.toast}>
      <span className={styles.toastTitle}>Token copied</span>
      <span className={styles.toastCode}>--bound-action-primary-bg</span>
    </div>
  ),

  progress: () => (
    <div className={styles.fill}>
      <Progress label="Contrast checks" value={72} />
    </div>
  ),

  spinner: () => <Spinner label="Checking tokens" />,

  skeleton: () => (
    <div className={styles.skeletonFrame}>
      <div className={styles.skeletonRow}>
        <Skeleton shape="circle" size="sm" animated={false} />
        <Skeleton shape="text" size="sm" lines={2} animated={false} />
      </div>
    </div>
  ),
} satisfies Partial<Record<ComponentId, () => ReactNode>>;
