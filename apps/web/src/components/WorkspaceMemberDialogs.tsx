import { AlertDialog, Avatar, Badge, Button, Drawer, Select, Switch } from '@boundui/ui';
import type { Direction } from '@boundui/contracts/literals';
import { pick } from './specimens/options';
import {
  MEMBER_ROLES,
  MEMBER_ROLE_OPTIONS,
  STATUS_LABELS,
  STATUS_TONES,
  type MemberRole,
  type WorkspaceMember,
} from './workspace-preview-data';
import styles from './WorkspacePreview.module.css';

export function isolateLtrText(text: string, dir: Direction): string {
  return dir === 'rtl' ? `\u2066${text}\u2069` : text;
}

export function MemberIdentity({ member }: { member: WorkspaceMember }) {
  return (
    <div className={styles.memberIdentity}>
      <Avatar name={member.name} size="sm" decorative />
      <div className={styles.memberMeta}>
        <div className={styles.memberName}>
          <bdi dir="ltr">{member.name}</bdi>
        </div>
        <div className={styles.memberEmail}>
          <bdi dir="ltr">{member.email}</bdi>
        </div>
      </div>
    </div>
  );
}

interface WorkspaceMemberDialogsProps {
  readonly dir: Direction;
  readonly editOpen: boolean;
  readonly onEditOpenChange: (open: boolean) => void;
  readonly editingMember: WorkspaceMember | null;
  readonly draftRole: MemberRole;
  readonly onDraftRoleChange: (role: MemberRole) => void;
  readonly draftAlerts: boolean;
  readonly onDraftAlertsChange: (checked: boolean) => void;
  readonly onSaveMemberEdit: () => void;
  readonly removeOpen: boolean;
  readonly onRemoveOpenChange: (open: boolean) => void;
  readonly removingMember: WorkspaceMember | null;
  readonly onConfirmRemoveMember: () => void;
}

/** Edit-role Drawer and remove-member AlertDialog scoped inside the live preview ThemeProvider. */
export function WorkspaceMemberDialogs({
  dir,
  editOpen,
  onEditOpenChange,
  editingMember,
  draftRole,
  onDraftRoleChange,
  draftAlerts,
  onDraftAlertsChange,
  onSaveMemberEdit,
  removeOpen,
  onRemoveOpenChange,
  removingMember,
  onConfirmRemoveMember,
}: WorkspaceMemberDialogsProps) {
  return (
    <>
      <Drawer
        open={editOpen}
        onOpenChange={onEditOpenChange}
        title={isolateLtrText(editingMember ? `Edit ${editingMember.name}` : 'Edit member', dir)}
        description={editingMember ? isolateLtrText(editingMember.email, dir) : undefined}
      >
        <div className={styles.drawerBody}>
          {editingMember ? (
            <div className={styles.drawerSummary}>
              <MemberIdentity member={editingMember} />
              <Badge tone={STATUS_TONES[editingMember.status]}>
                {STATUS_LABELS[editingMember.status]}
              </Badge>
            </div>
          ) : null}
          <Select
            label="Role"
            options={MEMBER_ROLE_OPTIONS}
            value={draftRole}
            onValueChange={pick(MEMBER_ROLES, onDraftRoleChange)}
          />
          <div className={styles.drawerField}>
            <Switch
              label="Release approval notifications"
              checked={draftAlerts}
              onCheckedChange={onDraftAlertsChange}
            />
            <p className={styles.drawerHint}>
              <bdi dir="ltr">Send an alert when a production deploy waits for sign-off.</bdi>
            </p>
          </div>
          <div className={styles.drawerActions}>
            <Button variant="ghost" onClick={() => onEditOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={onSaveMemberEdit}>
              Save changes
            </Button>
          </div>
        </div>
      </Drawer>

      <AlertDialog
        open={removeOpen}
        onOpenChange={onRemoveOpenChange}
        title={isolateLtrText(
          removingMember ? `Remove ${removingMember.name}?` : 'Remove member?',
          dir,
        )}
        description={isolateLtrText(
          removingMember
            ? `${removingMember.email} will lose workspace and release access immediately.`
            : 'This member will lose workspace access immediately.',
          dir,
        )}
        confirmLabel="Remove member"
        cancelLabel="Cancel"
        onConfirm={onConfirmRemoveMember}
      />
    </>
  );
}
