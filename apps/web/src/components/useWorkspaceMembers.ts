import { useEffect, useMemo, useRef, useState } from 'react';
import { useToast, type MenuItem } from '@boundui/ui';
import type { StatusTone } from '@boundui/contracts/literals';
import {
  INITIAL_MEMBERS,
  ROLE_LABELS,
  SEAT_LIMIT,
  formatNameFromEmail,
  patchMember,
  validateInviteEmail,
  type ActiveOrInvitedStatus,
  type MemberRole,
  type MemberStatus,
  type RoleFilter,
  type WorkspaceMember,
} from './workspace-preview-data';

export function useWorkspaceMembers(onRowRemoved?: () => void) {
  const { toast, dismiss } = useToast();
  const nextIdRef = useRef(1);
  const undoToastIdsRef = useRef<Set<string>>(new Set());
  const [members, setMembers] = useState<readonly WorkspaceMember[]>(INITIAL_MEMBERS);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [activeOnly, setActiveOnly] = useState(false);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<MemberRole>('editor');
  const [inviteError, setInviteError] = useState<string | undefined>(undefined);

  const [editOpen, setEditOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<WorkspaceMember | null>(null);
  const [draftRole, setDraftRole] = useState<MemberRole>('editor');
  const [draftAlerts, setDraftAlerts] = useState(true);

  const [removeOpen, setRemoveOpen] = useState(false);
  const [removingMember, setRemovingMember] = useState<WorkspaceMember | null>(null);

  useEffect(() => {
    const trackedIds = undoToastIdsRef.current;
    return () => {
      for (const id of trackedIds) dismiss(id);
      trackedIds.clear();
    };
  }, [dismiss]);

  const visibleMembers = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return members.filter((member) => {
      if (activeOnly && member.status !== 'active') return false;
      if (roleFilter !== 'all' && member.role !== roleFilter) return false;
      if (!needle) return true;
      return `${member.name} ${member.email}`.toLowerCase().includes(needle);
    });
  }, [activeOnly, members, roleFilter, searchQuery]);

  const hasFilters = searchQuery.trim().length > 0 || roleFilter !== 'all' || activeOnly;
  const seatTone: StatusTone = members.length >= SEAT_LIMIT ? 'warning' : 'success';

  const resetFilters = () => {
    setSearchQuery('');
    setRoleFilter('all');
    setActiveOnly(false);
  };

  const restoreTeam = () => {
    for (const id of undoToastIdsRef.current) dismiss(id);
    undoToastIdsRef.current.clear();
    setMembers(INITIAL_MEMBERS);
  };

  const handleInviteOpenChange = (open: boolean) => {
    setInviteOpen(open);
    if (!open) {
      setInviteEmail('');
      setInviteRole('editor');
      setInviteError(undefined);
    }
  };

  const updateInviteEmail = (next: string) => {
    setInviteEmail(next);
    if (inviteError) setInviteError(undefined);
  };

  const submitInvite = () => {
    const check = validateInviteEmail(inviteEmail, members);
    if (check.error) {
      setInviteError(check.error);
      return;
    }
    const created: WorkspaceMember = {
      id: `member-${nextIdRef.current++}`,
      name: formatNameFromEmail(check.email),
      email: check.email,
      role: inviteRole,
      status: 'invited',
      releaseAlerts: inviteRole !== 'viewer',
    };
    setMembers((current) => [created, ...current]);
    if (activeOnly || (roleFilter !== 'all' && roleFilter !== inviteRole) || searchQuery.trim()) {
      resetFilters();
    }
    handleInviteOpenChange(false);
    toast({
      title: `Invited ${created.name}`,
      description: `${created.email} added as ${ROLE_LABELS[inviteRole]}.`,
      tone: 'success',
    });
  };

  const openEditDrawer = (member: WorkspaceMember) => {
    setEditingMember(member);
    setDraftRole(member.role);
    setDraftAlerts(member.releaseAlerts);
    setEditOpen(true);
  };

  const saveMemberEdit = () => {
    if (!editingMember) return;
    const target = editingMember;
    setMembers((current) =>
      patchMember(current, target.id, { role: draftRole, releaseAlerts: draftAlerts }),
    );
    setEditOpen(false);
    toast({
      title: `Updated ${target.name}`,
      description: `Role set to ${ROLE_LABELS[draftRole]}. Release alerts ${draftAlerts ? 'enabled' : 'muted'}.`,
      tone: 'success',
    });
  };

  const toggleMemberAccess = (member: WorkspaceMember) => {
    const previousStatus = member.status;
    const previousStatusBeforePause = member.statusBeforePause;
    const paused = member.status !== 'paused';
    const nextStatus: MemberStatus = paused ? 'paused' : (member.statusBeforePause ?? 'active');
    const nextStatusBeforePause: ActiveOrInvitedStatus | undefined = paused
      ? member.status === 'invited'
        ? 'invited'
        : 'active'
      : undefined;
    const toastId = `access-${member.id}`;

    setMembers((current) =>
      patchMember(current, member.id, {
        status: nextStatus,
        statusBeforePause: nextStatusBeforePause,
      }),
    );

    if (paused && activeOnly) onRowRemoved?.();

    undoToastIdsRef.current.add(toastId);
    toast({
      id: toastId,
      title: paused ? `Paused access for ${member.name}` : `Restored access for ${member.name}`,
      description: paused
        ? 'Sign-in sessions are suspended until restored.'
        : nextStatus === 'invited'
          ? 'Pending workspace invite is active again.'
          : 'Workspace and release permissions are active again.',
      tone: paused ? 'info' : 'success',
      action: {
        label: 'Undo',
        onClick: () => {
          setMembers((current) => {
            const existing = current.find((entry) => entry.id === member.id);
            if (!existing || existing.status !== nextStatus) return current;
            return patchMember(current, member.id, {
              status: previousStatus,
              statusBeforePause: previousStatusBeforePause,
            });
          });
          undoToastIdsRef.current.delete(toastId);
        },
      },
    });
  };

  const confirmRemoveMember = () => {
    if (!removingMember) return;
    const target = removingMember;
    const accessToastId = `access-${target.id}`;
    if (undoToastIdsRef.current.delete(accessToastId)) {
      dismiss(accessToastId);
    }
    setMembers((current) => current.filter((member) => member.id !== target.id));
    if (editingMember?.id === target.id) setEditOpen(false);
    toast({
      title: `Removed ${target.name}`,
      description: `${target.email} no longer has access to this workspace.`,
      tone: 'neutral',
    });
    onRowRemoved?.();
  };

  const rowMenuItems = (member: WorkspaceMember): readonly MenuItem[] => [
    { id: `edit-${member.id}`, label: 'Edit role', onSelect: () => openEditDrawer(member) },
    {
      id: `toggle-${member.id}`,
      label: member.status === 'paused' ? 'Restore access' : 'Pause access',
      onSelect: () => toggleMemberAccess(member),
    },
    {
      id: `remove-${member.id}`,
      label: 'Remove member',
      tone: 'danger',
      separatorBefore: true,
      onSelect: () => {
        setRemovingMember(member);
        setRemoveOpen(true);
      },
    },
  ];

  return {
    members,
    visibleMembers,
    hasFilters,
    seatTone,
    searchQuery,
    setSearchQuery,
    roleFilter,
    setRoleFilter,
    activeOnly,
    setActiveOnly,
    resetFilters,
    restoreTeam,
    inviteOpen,
    handleInviteOpenChange,
    inviteEmail,
    updateInviteEmail,
    inviteRole,
    setInviteRole,
    inviteError,
    submitInvite,
    editOpen,
    setEditOpen,
    editingMember,
    draftRole,
    setDraftRole,
    draftAlerts,
    setDraftAlerts,
    saveMemberEdit,
    removeOpen,
    setRemoveOpen,
    removingMember,
    confirmRemoveMember,
    rowMenuItems,
  };
}
