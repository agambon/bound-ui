import { Avatar, Badge, Button, Card } from '@boundui/ui';
import type { IconName } from '../lib/icon-names';
import { Icon } from './Icon';
import styles from './WorkspacePreview.module.css';

export type WorkspaceSectionId = 'overview' | 'members' | 'approvals' | 'policy';

interface NavEntry {
  readonly id: WorkspaceSectionId;
  readonly label: string;
  readonly icon: IconName;
  readonly count?: string | undefined;
}

interface WorkspaceNavRailProps {
  readonly presetLabel: string;
  readonly isDefaultRecipe: boolean;
  readonly activeSection: WorkspaceSectionId;
  readonly memberCount: number;
  readonly onSelectSection: (section: WorkspaceSectionId) => void;
}

export function WorkspaceNavRail({
  presetLabel,
  isDefaultRecipe,
  activeSection,
  memberCount,
  onSelectSection,
}: WorkspaceNavRailProps) {
  const items: readonly NavEntry[] = [
    { id: 'overview', label: 'Overview', icon: 'home' },
    { id: 'members', label: 'Members', icon: 'components', count: String(memberCount) },
    { id: 'approvals', label: 'Approvals', icon: 'motion' },
    { id: 'policy', label: 'Policy', icon: 'docs' },
  ];

  return (
    <aside className={styles.railColumn}>
      <div className={styles.railSlot}>
        <Card surface="elevated" padding="sm">
          <div className={styles.railInner}>
            <div className={styles.railHeader}>
              <div className={styles.railBrandRow}>
                <span className={styles.railMark} aria-hidden="true">
                  NC
                </span>
                <div className={styles.railBrandText}>
                  <span className={styles.railAppName}>
                    <bdi dir="ltr">Northstar Cloud</bdi>
                  </span>
                  <span className={styles.railSub}>Sample app</span>
                </div>
              </div>
              <Badge tone="neutral">{isDefaultRecipe ? 'Starter' : presetLabel}</Badge>
            </div>

            <nav className={styles.railNav} aria-label="Sample workspace sections">
              {items.map((item) => {
                const isCurrent = activeSection === item.id;
                return (
                  <div key={item.id} className={styles.railNavItem}>
                    <Button
                      variant={isCurrent ? 'secondary' : 'ghost'}
                      size="sm"
                      fullWidth
                      ariaPressed={isCurrent}
                      onClick={() => onSelectSection(item.id)}
                    >
                      <span className={styles.railBtnContent}>
                        <span className={styles.railIcon} aria-hidden="true">
                          <Icon name={item.icon} />
                        </span>
                        <span className={styles.railItemLabel}>{item.label}</span>
                        {item.count ? <span className={styles.railCount}>{item.count}</span> : null}
                      </span>
                    </Button>
                  </div>
                );
              })}
            </nav>

            <div className={styles.railFooter}>
              <div className={styles.railUser}>
                <Avatar name="Elena Park" size="sm" decorative />
                <div className={styles.railUserMeta}>
                  <span className={styles.railUserName}>
                    <bdi dir="ltr">Elena Park</bdi>
                  </span>
                  <span className={styles.railUserRole}>Owner · Local preview</span>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </aside>
  );
}
