import { useState, type ReactNode } from 'react';
import type { ComponentId } from '@boundui/contracts/literals';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Separator,
  Table,
  TagGroup,
  type TagItem,
} from '@boundui/ui';
import styles from '../CatalogPreviews.module.css';

const TABLE_ROWS = [
  { token: '--bound-text-primary', value: 'oklch(0.2 0.012 250)', contrast: '18.09:1' },
  { token: '--bound-action-primary-bg', value: 'oklch(0.442 0.078 224)', contrast: '7.52:1' },
] as const;

const TAG_PREVIEW_ITEMS: readonly TagItem[] = [
  { value: 'status', label: 'Status: Overdue', tone: 'danger' },
  { value: 'vendor', label: 'Vendor: Acme', tone: 'info' },
];

function TagGroupPreview() {
  const [items, setItems] = useState<readonly TagItem[]>(TAG_PREVIEW_ITEMS);
  return (
    <div className={styles.fill}>
      <TagGroup
        label="Active filters"
        labelHidden
        items={items}
        onRemove={(value) => setItems((prev) => prev.filter((item) => item.value !== value))}
        onClearAll={() => setItems([])}
        emptyText="No active filters"
      />
    </div>
  );
}

export const SURFACE_PREVIEWS = {
  badge: () => (
    <div className={styles.badgeRow}>
      <Badge tone="neutral">Draft</Badge>
      <Badge tone="info">In review</Badge>
      <Badge tone="success">Published</Badge>
      <Badge tone="warning">Deprecated</Badge>
      <Badge tone="danger">Removed</Badge>
    </div>
  ),

  'tag-group': () => <TagGroupPreview />,

  'empty-state': () => (
    <div className={styles.fill}>
      <EmptyState
        compact
        title="No matching rows"
        description="Reset filters to view all items."
        action={
          <Button variant="secondary" size="sm">
            Reset
          </Button>
        }
      />
    </div>
  ),

  avatar: () => (
    <div className={styles.avatarRow}>
      <Avatar name="Jordan Avery" size="sm" />
      <Avatar name="Bound UI" size="md" />
      <Avatar name="Mina Sato" size="lg" />
    </div>
  ),

  card: () => (
    <div className={styles.fill}>
      <Card surface="elevated" padding="sm">
        <div className={styles.stack}>
          <div className={styles.popoverMeta}>
            <span className={styles.overlayTitle}>Token set</span>
            <Badge tone="success">AAA</Badge>
          </div>
          <span className={styles.overlayBody}>All pairs passing.</span>
        </div>
      </Card>
    </div>
  ),

  table: () => (
    <div className={styles.tableFrame}>
      <Table>
        <thead>
          <tr>
            <th scope="col">Token</th>
            <th scope="col" className={styles.tableOptional}>
              Value
            </th>
            <th scope="col">Contrast</th>
          </tr>
        </thead>
        <tbody>
          {TABLE_ROWS.map((row) => (
            <tr key={row.token}>
              <td>
                <code className={styles.tableCode}>{row.token}</code>
              </td>
              <td className={styles.tableOptional}>
                <code className={styles.tableCode}>{row.value}</code>
              </td>
              <td className={styles.tableContrast}>
                <span>{row.contrast}</span>
                <Badge tone="success">AAA</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  ),

  separator: () => (
    <div className={styles.separatorFrame}>
      <span className={styles.separatorLabel}>Protected</span>
      <Separator />
      <span className={styles.separatorLabel}>Scoped</span>
    </div>
  ),
} satisfies Partial<Record<ComponentId, () => ReactNode>>;
