import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accordion,
  Badge,
  Button,
  Card,
  Dialog,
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
import type {
  ColorScheme,
  ContrastMode,
  Direction,
  MotionMode,
  ThemeMode,
} from '@boundui/contracts/literals';
import { useCopyToClipboard } from '../lib/clipboard';
import { useSiteSyncedState } from '../lib/stage-controls';
import { pick } from './specimens/options';
import { useWorkspaceMembers } from './useWorkspaceMembers';
import { BrandTokensDialog } from './BrandTokensDialog';
import { ChartsAlertsShowcasePanel, FormsShowcasePanel } from './CreateShowcasePanels';
import { WorkspaceKpiStrip } from './WorkspaceKpiStrip';
import { MemberIdentity, WorkspaceMemberDialogs, isolateLtrText } from './WorkspaceMemberDialogs';
import { WorkspaceNavRail, type WorkspaceSectionId } from './WorkspaceNavRail';
import {
  CreateInspectorRail,
  CreatePresetStrip,
  WorkspacePreviewFrameBar,
  type PreviewCanvasTab,
} from './WorkspaceStageToolbar';
import {
  DEFAULT_THEME_RECIPE,
  applyCompiledRecipeVars,
  clearCompiledRecipeVars,
  compileThemeRecipe,
  decodeThemePreset,
  encodeThemePreset,
  findMatchingPreset,
  recipesEqual,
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
} from './workspace-preview-data';
import styles from './WorkspacePreview.module.css';

const PRESET_PARAM = 'preset';

const POLICY_ACCORDION_ITEMS: readonly AccordionItem[] = POLICY_ITEMS.map((item) => ({
  ...item,
  content: <bdi dir="ltr">{item.content}</bdi>,
}));

export function WorkspacePreview() {
  const siteMotion = useResolvedMotion();
  const siteTheme = useResolvedTheme();
  const copyToClipboard = useCopyToClipboard();
  const skinScopeRef = useRef<HTMLDivElement>(null);
  const membersHeadingRef = useRef<HTMLHeadingElement>(null);
  const policyRegionRef = useRef<HTMLDivElement>(null);

  const focusMembersHeading = () => {
    requestAnimationFrame(() => {
      membersHeadingRef.current?.focus();
    });
  };
  const ws = useWorkspaceMembers(focusMembersHeading);

  const [recipe, setRecipe] = useState<ThemeRecipe>(DEFAULT_THEME_RECIPE);
  const [previewTheme, setPreviewTheme] = useSiteSyncedState<ThemeMode>(siteTheme);
  const [dir, setDir] = useState<Direction>('ltr');
  const [motion, setMotion] = useSiteSyncedState<MotionMode>(siteMotion);
  const [activeTab, setActiveTab] = useState<PreviewCanvasTab>('workspace');
  const [activeSection, setActiveSection] = useState<WorkspaceSectionId>('overview');
  const [mobileAxesOpen, setMobileAxesOpen] = useState(false);
  const [tokensOpen, setTokensOpen] = useState(false);

  // Hydrate shareable `?preset=` URL query on mount so links reproduce the exact 6-axis theme.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get(PRESET_PARAM);
    const decoded = decodeThemePreset(requested);
    if (decoded) setRecipe(decoded);
  }, []);

  const matchedPreset = useMemo(() => findMatchingPreset(recipe), [recipe]);
  const isDefaultRecipe = useMemo(() => recipesEqual(recipe, DEFAULT_THEME_RECIPE), [recipe]);
  const compiled = useMemo(() => compileThemeRecipe(recipe), [recipe]);
  const motionActive = motion === 'full';
  const previewScheme: ColorScheme = previewTheme.startsWith('dark') ? 'dark' : 'light';
  const previewContrast: ContrastMode = previewTheme.endsWith('-contrast') ? 'high' : 'standard';

  const syncPresetUrl = (next: ThemeRecipe) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (recipesEqual(next, DEFAULT_THEME_RECIPE)) url.searchParams.delete(PRESET_PARAM);
    else url.searchParams.set(PRESET_PARAM, encodeThemePreset(next));
    window.history.replaceState(window.history.state, '', url);
  };

  const handleSelectPreset = (preset: ThemePresetSpec) => {
    setRecipe(preset.recipe);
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
    applyCompiledRecipeVars(node, isDefaultRecipe ? null : compiled, previewTheme, motionActive);
    return () => clearCompiledRecipeVars(node);
  }, [compiled, isDefaultRecipe, motionActive, previewTheme]);

  const presetLabel = matchedPreset ? matchedPreset.label : 'Custom';

  return (
    <div className={styles.root}>
      <header className={styles.pageHead}>
        <div className={styles.headIntro}>
          <h1 className={styles.pageTitle}>Create a Bound UI theme</h1>
          <p className={styles.pageLead}>
            Compose neutrals, OKLCH accents, radius, type, motion, and density live on locked{' '}
            <code>@boundui/ui</code> components, verified across all four WCAG themes and exported
            to <code>bound.theme.json</code>.
          </p>
        </div>
        <div className={styles.workbenchActionRow}>
          <div className={styles.mobileAxesToggle}>
            <Button
              variant="secondary"
              size="sm"
              ariaPressed={mobileAxesOpen}
              onClick={() => setMobileAxesOpen((open) => !open)}
            >
              {mobileAxesOpen ? 'Hide controls' : 'Customize tokens'}
            </Button>
          </div>
          {!isDefaultRecipe ? (
            <Button variant="ghost" size="sm" onClick={handleReset}>
              Reset
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" onClick={handleCopyLink}>
            Copy preset link
          </Button>
          <Button variant="primary" size="sm" onClick={() => setTokensOpen(true)}>
            Export theme
          </Button>
        </div>
      </header>

      <CreatePresetStrip matchedPreset={matchedPreset} onSelectPreset={handleSelectPreset} />

      <div className={styles.workbenchGrid}>
        <CreateInspectorRail
          recipe={recipe}
          compiled={compiled}
          previewTheme={previewTheme}
          mobileAxesOpen={mobileAxesOpen}
          onChangeRecipe={handleChangeRecipe}
        />

        <div className={styles.previewShell}>
          <WorkspacePreviewFrameBar
            activeTab={activeTab}
            previewTheme={previewTheme}
            dir={dir}
            motion={motion}
            onSelectTab={setActiveTab}
            onSelectTheme={setPreviewTheme}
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
            <ThemeProvider
              theme={previewScheme}
              contrast={previewContrast}
              density={recipe.density}
              dir={dir}
              motion={motion}
            >
              <div className={styles.workspace} data-nosnippet="">
                <div className={styles.appFrame}>
                  {activeTab === 'workspace' ? (
                    <div className={styles.shellGrid}>
                      <WorkspaceNavRail
                        presetLabel={presetLabel}
                        isDefaultRecipe={isDefaultRecipe}
                        activeSection={activeSection}
                        memberCount={ws.members.length}
                        onSelectSection={handleSelectSection}
                      />
                      <div className={styles.shellMain}>
                        <WorkspaceKpiStrip members={ws.members} seatTone={ws.seatTone} />
                        <Card surface="elevated" padding="lg">
                          <div className={styles.appStack}>
                            <header className={styles.appHeader}>
                              <div className={styles.appHeadingGroup}>
                                <div className={styles.titleRow}>
                                  <h2
                                    ref={membersHeadingRef}
                                    tabIndex={-1}
                                    className={styles.appTitle}
                                  >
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
                                        ws.inviteError
                                          ? isolateLtrText(ws.inviteError, dir)
                                          : undefined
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
                  ) : activeTab === 'forms' ? (
                    <FormsShowcasePanel />
                  ) : (
                    <ChartsAlertsShowcasePanel />
                  )}
                </div>
              </div>

              <WorkspaceMemberDialogs
                dir={dir}
                editOpen={ws.editOpen}
                onEditOpenChange={ws.setEditOpen}
                editingMember={ws.editingMember}
                draftRole={ws.draftRole}
                onDraftRoleChange={ws.setDraftRole}
                draftAlerts={ws.draftAlerts}
                onDraftAlertsChange={ws.setDraftAlerts}
                onSaveMemberEdit={ws.saveMemberEdit}
                removeOpen={ws.removeOpen}
                onRemoveOpenChange={ws.setRemoveOpen}
                removingMember={ws.removingMember}
                onConfirmRemoveMember={ws.confirmRemoveMember}
              />
            </ThemeProvider>
          </div>
        </div>
      </div>

      <BrandTokensDialog
        open={tokensOpen}
        onOpenChange={setTokensOpen}
        label={presetLabel}
        compiled={compiled}
      />
    </div>
  );
}
