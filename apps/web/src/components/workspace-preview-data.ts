import type { AccordionItem } from '@boundui/ui';
import type { StatusTone } from '@boundui/contracts/literals';

export type MemberRole = 'admin' | 'editor' | 'viewer';
export type RoleFilter = 'all' | MemberRole;
export type MemberStatus = 'active' | 'invited' | 'paused';
export type ActiveOrInvitedStatus = Exclude<MemberStatus, 'paused'>;

export interface WorkspaceMember {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: MemberRole;
  readonly status: MemberStatus;
  readonly statusBeforePause?: ActiveOrInvitedStatus | undefined;
  readonly releaseAlerts: boolean;
}

export const SEAT_LIMIT = 10;

export const MEMBER_ROLES: readonly MemberRole[] = ['admin', 'editor', 'viewer'] as const;
export const ROLE_FILTERS: readonly RoleFilter[] = ['all', 'admin', 'editor', 'viewer'] as const;

export const ROLE_LABELS: Readonly<Record<MemberRole, string>> = {
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

export const STATUS_LABELS: Readonly<Record<MemberStatus, string>> = {
  active: 'Active',
  invited: 'Invited',
  paused: 'Paused',
};

export const STATUS_TONES: Readonly<Record<MemberStatus, StatusTone>> = {
  active: 'success',
  invited: 'info',
  paused: 'neutral',
};

export const MEMBER_ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Editor' },
  { value: 'viewer', label: 'Viewer' },
] as const;

export const ROLE_FILTER_OPTIONS = [
  { value: 'all', label: 'All roles' },
  ...MEMBER_ROLE_OPTIONS,
] as const;

export const INITIAL_MEMBERS: readonly WorkspaceMember[] = [
  {
    id: 'maya-lin',
    name: 'Maya Lin',
    email: 'maya.lin@northstar.dev',
    role: 'admin',
    status: 'active',
    releaseAlerts: true,
  },
  {
    id: 'devon-brooks',
    name: 'Devon Brooks',
    email: 'devon.brooks@northstar.dev',
    role: 'editor',
    status: 'active',
    releaseAlerts: true,
  },
  {
    id: 'priya-nair',
    name: 'Priya Nair',
    email: 'priya.nair@northstar.dev',
    role: 'editor',
    status: 'invited',
    releaseAlerts: false,
  },
  {
    id: 'samir-haddad',
    name: 'Samir Haddad',
    email: 'samir.haddad@northstar.dev',
    role: 'viewer',
    status: 'paused',
    releaseAlerts: false,
  },
];

export const POLICY_ITEMS: readonly AccordionItem[] = [
  {
    value: 'sso-audit',
    title: 'Sample Northstar policy',
    content:
      'Example workspace policy for Northstar Cloud: single sign-on is required for Admin and Editor roles, and recent role changes stay in the sample activity log.',
  },
];

export function formatNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  const words = local
    .split(/[._+-]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (words.length === 0) return 'New Member';
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export function validateInviteEmail(
  rawEmail: string,
  members: readonly WorkspaceMember[],
): { email: string; error?: string } {
  const email = rawEmail.trim().toLowerCase();
  if (members.length >= SEAT_LIMIT) {
    return { email, error: `All ${SEAT_LIMIT} seats are assigned. Remove a member first.` };
  }
  if (!email) return { email, error: 'Enter a work email address.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { email, error: 'Enter a valid work email address, such as jordan@northstar.dev.' };
  }
  if (members.some((member) => member.email.toLowerCase() === email)) {
    return { email, error: 'That email already has a seat in this workspace.' };
  }
  return { email };
}

export function patchMember(
  members: readonly WorkspaceMember[],
  id: string,
  patch: Partial<Pick<WorkspaceMember, 'role' | 'status' | 'statusBeforePause' | 'releaseAlerts'>>,
): readonly WorkspaceMember[] {
  return members.map((member) => (member.id === id ? { ...member, ...patch } : member));
}
