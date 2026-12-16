import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accordion,
  AlertDialog,
  Avatar,
  Badge,
  Button,
  Card,
  Dialog,
  Drawer,
  Field,
  Input,
  Menu,
  Select,
  Switch,
  Table,
  ThemeProvider,
  type AccordionItem,
} from '@boundui/ui';
import { useResolvedMotion, useResolvedTheme } from '@boundui/ui/theme';
import type { Direction, MotionMode } from '@boundui/contracts/literals';
import { useCopyToClipboard } from '../lib/clipboard';
import { useSiteSyncedState } from '../lib/stage-controls';
import { pick } from './specimens/options';
import { useWorkspaceMembers } from './useWorkspaceMembers';
import { BrandTokensDialog } from './BrandTokensDialog';
import { WorkspaceKpiStrip } from './WorkspaceKpiStrip';
import { WorkspaceNavRail, type WorkspaceSectionId } from './WorkspaceNavRail';
import { WorkspacePreviewOptionsBar, WorkspaceStageToolbar } from './WorkspaceStageToolbar';
import {
  DEFAULT_THEME_RECIPE,
  PRESET_DEMO_LAYOUTS,
  applyCompiledRecipeVars,
  clearCompiledRecipeVars,
  compileThemeRecipe,
  decodeThemePreset,
  encodeThemePreset,
  findMatchingPreset,
  getPresetDemoLayout,
  recipesEqual,
  type DemoLayoutOptions,
  type ThemePresetSpec,
  type ThemeRecipe,
} from './workspace-brand-skins';
import {
  MEMBER_ROLES,
  MEMBER_ROLE_OPTIONS,
  POLICY_ITEMS,
  ROLE_FILTERS,
  ROLE_FILTER_OPTIONS,
  ROLE_LABELS,
  SEAT_LIMIT,
  STATUS_LABELS,
  STATUS_TONES,
  type WorkspaceMember,
} from './workspace-preview-data';
import styles from './WorkspacePreview.module.css';

const PRESET_PARAM = 'preset';
const DEFAULT_LAYOUT: DemoLayoutOptions = PRESET_DEMO_LAYOUTS.default;

const POLICY_ACCORDION_ITEMS: readonly AccordionItem[] = POLICY_ITEMS.map((item) => ({
  ...item,
  content: <bdi dir="ltr">{item.content}</bdi>,
}));

function isolateLtrText(text: string, dir: Direction): string {
  return dir === 'rtl' ? `\u2066${text}\u2069` : text;
}

function MemberIdentity({ member }: { member: WorkspaceMember }) {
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

export function WorkspacePreview() {
  const siteMotion = useResolvedMotion();
  const siteTheme = useResolvedTheme();
  const copyToClipboard = useCopyToClipboard();
  const skinScopeRef = useRef<HTMLDivElement>(null);
  const membersHeadingRef = useRef<HTMLHeadingElement>(null);
  const focusMembersHeading = () => {
    requestAnimationFrame(() => {
      membersHeadingRef.current?.focus();
    });
  };
  const ws = useWorkspaceMembers(focusMembersHeading);

  const [recipe, setRecipe] = useState<ThemeRecipe>(DEFAULT_THEME_RECIPE);
  const [layout, setLayout] = useState<DemoLayoutOptions>(DEFAULT_LAYOUT);
  const [dir, setDir] = useState<Direction>('ltr');
  const [motion, setMotion] = useSiteSyncedState<MotionMode>(siteMotion);
  const [activeSection, setActiveSection] = useState<WorkspaceSectionId>('overview');
  const [tokensOpen, setTokensOpen] = useState(false);
  const policyRegionRef = useRef<HTMLDivElement>(null);

  // Hydrate shareable `?preset=` URL query on mount so links reproduce the exact 6-axis theme.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get(PRESET_PARAM);
    const decoded = decodeThemePreset(requested);
    if (!decoded) return;
    setRecipe(decoded);
    const match = findMatchingPreset(decoded);
    if (match) setLayout(getPresetDemoLayout(match.id));
  }, []);

  const matchedPreset = useMemo(() => findMatchingPreset(recipe), [recipe]);
  const isDefaultRecipe = useMemo(() => recipesEqual(recipe, DEFAULT_THEME_RECIPE), [recipe]);
  const compiled = useMemo(() => compileThemeRecipe(recipe), [recipe]);
  const motionActive = motion === 'full';

  const syncPresetUrl = (next: ThemeRecipe) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (recipesEqual(next, DEFAULT_THEME_RECIPE)) url.searchParams.delete(PRESET_PARAM);
    else url.searchParams.set(PRESET_PARAM, encodeThemePreset(next));
    window.history.replaceState(window.history.state, '', url);
  };

  const handleSelectPreset = (preset: ThemePresetSpec) => {
    setRecipe(preset.recipe);
    setLayout(getPresetDemoLayout(preset.id));
    syncPresetUrl(preset.recipe);
  };

  const handleChangeRecipe = (patch: Partial<ThemeRecipe>) => {
    setRecipe((current) => {
      const next = { ...current, ...patch };
      syncPresetUrl(next);
      return next;
    });
  };

  const handleReset = () => {
    setRecipe(DEFAULT_THEME_RECIPE);
    setLayout(DEFAULT_LAYOUT);
    syncPresetUrl(DEFAULT_THEME_RECIPE);
  };

  const handleCopyLink = () => {
    const url = new URL(window.location.href);
    url.searchParams.set(PRESET_PARAM, encodeThemePreset(recipe));
    void copyToClipboard(url.toString(), {
      successTitle: 'Copied shareable theme link',
      successDescription: `Preset ${encodeThemePreset(recipe)} copied to clipboard.`,
      errorTitle: 'Copy failed',
      errorDescription: 'Copy the URL from your browser address bar.',
    });
  };

  const handleSelectSection = (section: WorkspaceSectionId) => {
    setActiveSection(section);
    if (section === 'overview') {
      ws.setRoleFilter('all');
      ws.setActiveOnly(false);
    } else if (section === 'members') {
      ws.setRoleFilter('all');
      focusMembersHeading();
    } else if (section === 'approvals') {
      ws.setRoleFilter('admin');
      focusMembersHeading();
    } else if (section === 'policy') {
      policyRegionRef.current?.scrollIntoView({
        behavior: motion === 'full' ? 'smooth' : 'auto',
        block: 'nearest',
      });
    }
  };

  useEffect(() => {
    const node = skinScopeRef.current;
    if (!node) return;
    applyCompiledRecipeVars(node, isDefaultRecipe ? null : compiled, siteTheme, motionActive);
    return () => clearCompiledRecipeVars(node);
  }, [compiled, isDefaultRecipe, motionActive, siteTheme]);

  const presetLabel = matchedPreset ? matchedPreset.label : 'Custom';

  return (
    <div className={styles.root}>
      <WorkspaceStageToolbar
        recipe={recipe}
        compiled={compiled}
        matchedPreset={matchedPreset}
        isDefaultRecipe={isDefaultRecipe}
        onSelectPreset={handleSelectPreset}
        onChangeRecipe={handleChangeRecipe}
        onReset={handleReset}
        onCopyLink={handleCopyLink}
        onExportTokens={() => setTokensOpen(true)}
      />

      <div className={styles.previewShell}>
        <WorkspacePreviewOptionsBar
          layout={layout}
          dir={dir}
          motion={motion}
          onChangeLayout={(patch) => setLayout((cur) => ({ ...cur, ...patch }))}
          onSelectDir={setDir}
          onSelectMotion={setMotion}
        />

        <div
          ref={skinScopeRef}
          className={styles.skinScope}
          data-brand-example={matchedPreset?.id ?? 'custom'}
          data-recipe-radius={recipe.radius}
          data-testid="workspace-brand-scope"
        >
          <ThemeProvider density={recipe.density} dir={dir} motion={motion}>
            <div className={styles.workspace} data-nosnippet="">
              <div className={styles.appFrame}>
                <div className={styles.shellGrid}>
                  <WorkspaceNavRail
                    presetLabel={presetLabel}
                    isDefaultRecipe={isDefaultRecipe}
                    compiled={compiled}
                    layout={layout}
                    siteTheme={siteTheme}
                    motionActive={motionActive}
                    activeSection={activeSection}
                    memberCount={ws.members.length}
                    onSelectSection={handleSelectSection}
                  />
                  <div className={styles.shellMain}>
                    <WorkspaceKpiStrip
                      isDefaultRecipe={isDefaultRecipe}
                      compiled={compiled}
                      layout={layout}
                      siteTheme={siteTheme}
                      motionActive={motionActive}
                      members={ws.members}
                      seatTone={ws.seatTone}
                    />
                    <Card surface="elevated" padding="lg">
                      <div className={styles.appStack}>
                        <header className={styles.appHeader}>
                          <div className={styles.appHeadingGroup}>
                            <div className={styles.titleRow}>
                              <h2 ref={membersHeadingRef} tabIndex={-1} className={styles.appTitle}>
                                Workspace members
                              </h2>
                              <Badge tone={ws.seatTone}>
                                <bdi dir="ltr">{`${ws.members.length} of ${SEAT_LIMIT} seats`}</bdi>
                              </Badge>
                            </div>
                            <p className={styles.appSubtitle}>
                              <bdi dir="ltr">
                                Manage team roles, release approvals, and sign-in access for
                                Northstar Cloud.
                              </bdi>
                            </p>
                          </div>
                          <div className={styles.appHeaderAction}>
                            <Dialog
                              open={ws.inviteOpen}
                              onOpenChange={ws.handleInviteOpenChange}
                              title="Invite member"
                              description={isolateLtrText(
                                'Send a workspace invite and choose their release access level.',
                                dir,
                              )}
                              trigger="Invite member"
                              triggerVariant="primary"
                              footer={{
                                cancelLabel: 'Cancel',
                                primaryAction: {
                                  label: 'Send invite',
                                  type: 'submit',
                                  form: 'workspace-invite-form',
                                },
                              }}
                            >
                              <form
                                id="workspace-invite-form"
                                className={styles.dialogForm}
                                onSubmit={(event) => {
                                  event.preventDefault();
                                  ws.submitInvite();
                                }}
                                noValidate
                              >
                                <Field
                                  description={isolateLtrText(
                                    'Work email used for SSO sign-in.',
                                    dir,
                                  )}
                                  error={
                                    ws.inviteError ? isolateLtrText(ws.inviteError, dir) : undefined
                                  }
                                  required
                                >
                                  <Input
                                    label="Work email"
                                    type="email"
                                    autoComplete="email"
                                    inputMode="email"
                                    placeholder="jordan.chen@northstar.dev"
                                    value={ws.inviteEmail}
                                    onValueChange={ws.updateInviteEmail}
                                  />
                                </Field>
                                <Select
                                  label="Role"
                                  options={MEMBER_ROLE_OPTIONS}
                                  value={ws.inviteRole}
                                  onValueChange={pick(MEMBER_ROLES, ws.setInviteRole)}
                                />
                              </form>
                            </Dialog>
                          </div>
                        </header>

                        <div className={styles.filterBar}>
                          <div className={styles.searchField}>
                            <Input
                              label="Filter by name or email"
                              labelHidden
                              type="search"
                              placeholder="Filter by name or email"
                              value={ws.searchQuery}
                              onValueChange={ws.setSearchQuery}
                            />
                          </div>
                          <div className={styles.roleSelect}>
                            <Select
                              label="Filter by role"
                              labelHidden
                              options={ROLE_FILTER_OPTIONS}
                              value={ws.roleFilter}
                              onValueChange={pick(ROLE_FILTERS, ws.setRoleFilter)}
                            />
                          </div>
                          <div className={styles.activeSwitch}>
                            <Switch
                              label="Active only"
                              checked={ws.activeOnly}
                              onCheckedChange={ws.setActiveOnly}
                            />
                          </div>
                        </div>

                        {ws.visibleMembers.length === 0 ? (
                          <div className={styles.emptyState}>
                            <p className={styles.emptyText}>
                              <bdi dir="ltr">
                                {ws.hasFilters
                                  ? 'No workspace members match the current filters.'
                                  : 'All workspace seats are currently empty.'}
                              </bdi>
                            </p>
                            <Button
                              variant="secondary"
                              onClick={ws.hasFilters ? ws.resetFilters : ws.restoreTeam}
                            >
                              {ws.hasFilters ? 'Reset filters' : 'Restore sample team'}
                            </Button>
                          </div>
                        ) : (
                          <div className={styles.tableRegion}>
                            <div className={styles.tableWrap}>
                              <Table caption="Active, invited, and paused accounts">
                                <thead>
                                  <tr>
                                    <th scope="col">Member</th>
                                    <th scope="col">Role</th>
                                    <th scope="col">Status</th>
                                    <th scope="col" className={styles.actionsCol}>
                                      Actions
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {ws.visibleMembers.map((member) => (
                                    <tr key={member.id}>
                                      <th scope="row" className={styles.memberCell}>
                                        <MemberIdentity member={member} />
                                      </th>
                                      <td>
                                        <Badge tone="neutral">{ROLE_LABELS[member.role]}</Badge>
                                      </td>
                                      <td>
                                        <Badge tone={STATUS_TONES[member.status]}>
                                          {STATUS_LABELS[member.status]}
                                        </Badge>
                                      </td>
                                      <td className={styles.actionsCell}>
                                        <Menu
                                          trigger="Manage"
                                          triggerLabel={`Manage ${member.name}`}
                                          triggerVariant="secondary"
                                          triggerSize="sm"
                                          align="end"
                                          items={ws.rowMenuItems(member)}
                                        />
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </Table>
                            </div>
                            <p className={styles.tableScrollHint}>
                              <bdi dir="ltr">Swipe table to view status and actions.</bdi>
                            </p>
                          </div>
                        )}
                      </div>
                    </Card>

                    <div ref={policyRegionRef}>
                      <Card surface="elevated" padding="md">
                        <Accordion headingLevel={3} items={POLICY_ACCORDION_ITEMS} />
                      </Card>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <BrandTokensDialog
              open={tokensOpen}
              onOpenChange={setTokensOpen}
              label={presetLabel}
              compiled={compiled}
            />

            <Drawer
              open={ws.editOpen}
              onOpenChange={ws.setEditOpen}
              title={isolateLtrText(
                ws.editingMember ? `Edit ${ws.editingMember.name}` : 'Edit member',
                dir,
              )}
              description={
                ws.editingMember ? isolateLtrText(ws.editingMember.email, dir) : undefined
              }
            >
              <div className={styles.drawerBody}>
                {ws.editingMember ? (
                  <div className={styles.drawerSummary}>
                    <MemberIdentity member={ws.editingMember} />
                    <Badge tone={STATUS_TONES[ws.editingMember.status]}>
                      {STATUS_LABELS[ws.editingMember.status]}
                    </Badge>
                  </div>
                ) : null}
                <Select
                  label="Role"
                  options={MEMBER_ROLE_OPTIONS}
                  value={ws.draftRole}
                  onValueChange={pick(MEMBER_ROLES, ws.setDraftRole)}
                />
                <div className={styles.drawerField}>
                  <Switch
                    label="Release approval notifications"
                    checked={ws.draftAlerts}
                    onCheckedChange={ws.setDraftAlerts}
                  />
                  <p className={styles.drawerHint}>
                    <bdi dir="ltr">Send an alert when a production deploy waits for sign-off.</bdi>
                  </p>
                </div>
                <div className={styles.drawerActions}>
                  <Button variant="ghost" onClick={() => ws.setEditOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" onClick={ws.saveMemberEdit}>
                    Save changes
                  </Button>
                </div>
              </div>
            </Drawer>

            <AlertDialog
              open={ws.removeOpen}
              onOpenChange={ws.setRemoveOpen}
              title={isolateLtrText(
                ws.removingMember ? `Remove ${ws.removingMember.name}?` : 'Remove member?',
                dir,
              )}
              description={isolateLtrText(
                ws.removingMember
                  ? `${ws.removingMember.email} will lose workspace and release access immediately.`
                  : 'This member will lose workspace access immediately.',
                dir,
              )}
              confirmLabel="Remove member"
              cancelLabel="Cancel"
              onConfirm={ws.confirmRemoveMember}
            />
          </ThemeProvider>
        </div>
      </div>
    </div>
  );
}
