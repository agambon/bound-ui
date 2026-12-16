import type { ReactNode } from 'react';
import type { ComponentId } from '@boundui/contracts/literals';
import {
  Accordion,
  Badge,
  Breadcrumbs,
  Button,
  Collapsible,
  IconButton,
  Pagination,
  Tabs,
} from '@boundui/ui';
import { Icon } from '../Icon';
import styles from '../CatalogPreviews.module.css';

const NOOP = () => {};

const TAB_ITEMS = [
  {
    value: 'light',
    label: 'Light',
    content: <p className={styles.tabCopy}>White canvas and dark slate text.</p>,
  },
  {
    value: 'dark',
    label: 'Dark',
    content: <p className={styles.tabCopy}>Layered dark neutral surfaces.</p>,
  },
  {
    value: 'high-contrast',
    label: 'High contrast',
    content: <p className={styles.tabCopy}>7:1 text contrast across pairs.</p>,
  },
] as const;

const ACCORDION_ITEMS = [
  { value: 'tokens', title: 'Token contrast', content: 'Verified in all themes.' },
  { value: 'props', title: 'Closed props', content: 'No className or style.' },
] as const;

const ACCORDION_DEFAULT = ['tokens'] as const;

const BREADCRUMB_ITEMS = [
  { label: 'Home', href: '/' },
  { label: 'UI', href: '/components/' },
  { label: 'Button' },
] as const;

export const OVERLAY_PREVIEWS = {
  dialog: () => (
    <div className={styles.dialogBackdrop}>
      <div className={styles.dialogFrame}>
        <span className={styles.overlayTitle}>Rename token set</span>
        <span className={styles.overlayBody}>Updates 18 scoped tokens.</span>
        <div className={styles.dialogFooter}>
          <Button variant="secondary" size="sm">
            Cancel
          </Button>
          <Button variant="primary" size="sm">
            Save
          </Button>
        </div>
      </div>
    </div>
  ),

  'alert-dialog': () => (
    <div className={styles.dialogBackdrop}>
      <div className={styles.dialogFrame}>
        <span className={styles.overlayTitle}>Delete token set?</span>
        <span className={styles.overlayBody}>Removes 18 scoped tokens.</span>
        <div className={styles.dialogFooter}>
          <Button variant="secondary" size="sm">
            Cancel
          </Button>
          <Button variant="destructive" size="sm">
            Delete
          </Button>
        </div>
      </div>
    </div>
  ),

  drawer: () => (
    <div className={styles.drawerViewport}>
      <div className={styles.drawerBackdrop}>
        <span className={styles.drawerGhostLong} />
        <span className={styles.drawerGhostShort} />
        <div className={styles.drawerScrim} />
      </div>
      <div className={styles.drawerPanel}>
        <span className={styles.overlayTitle}>Token details</span>
        <div className={styles.drawerRow}>
          <span className={styles.drawerKey}>Space</span>
          <span className={styles.drawerVal}>OKLCH</span>
        </div>
        <div className={styles.drawerRow}>
          <span className={styles.drawerKey}>Grade</span>
          <Badge tone="success">AAA</Badge>
        </div>
      </div>
    </div>
  ),

  'command-palette': () => (
    <div className={styles.paletteFrame}>
      <div className={styles.paletteSearch}>
        <Icon name="search" />
        <span className={styles.palettePlaceholder}>Jump to token...</span>
      </div>
      <div className={styles.paletteList}>
        <div className={styles.paletteItemActive}>
          <span className={styles.paletteCode}>--bound-focus-ring</span>
          <span className={styles.shortcut}>Enter</span>
        </div>
        <div className={styles.paletteItem}>
          <span>Export DTCG JSON</span>
        </div>
      </div>
    </div>
  ),

  menu: () => (
    <div className={styles.menuFrame}>
      <div className={styles.menuItemActive}>
        <span>Copy variable</span>
        <span className={styles.shortcut}>C</span>
      </div>
      <div className={styles.menuItem}>
        <span>Duplicate</span>
      </div>
      <div className={styles.menuDivider} />
      <div className={styles.menuItemDanger}>
        <span>Delete token</span>
      </div>
    </div>
  ),

  popover: () => (
    <div className={styles.popoverWrap}>
      <Button variant="secondary" size="sm">
        Contrast
      </Button>
      <div className={styles.popoverFrame}>
        <div className={styles.popoverMeta}>
          <span className={styles.popoverRatio}>7.52:1</span>
          <Badge tone="success">AAA</Badge>
        </div>
        <span className={styles.popoverSub}>APCA Lc -90.5</span>
      </div>
    </div>
  ),

  tooltip: () => (
    <div className={styles.tooltipWrap}>
      <span className={styles.tooltipBubble}>Copy --bound-focus-ring</span>
      <span className={styles.tooltipAnchor}>
        <IconButton label="Copy token" variant="secondary" size="sm" icon={<Icon name="copy" />} />
      </span>
    </div>
  ),

  tabs: () => (
    <div className={styles.tabsFrame}>
      <Tabs defaultValue="light" items={TAB_ITEMS} />
    </div>
  ),

  accordion: () => (
    <div className={styles.accordionFrame}>
      <Accordion headingLevel={4} defaultValue={ACCORDION_DEFAULT} items={ACCORDION_ITEMS} />
    </div>
  ),

  collapsible: () => (
    <div className={styles.fill}>
      <Collapsible defaultOpen trigger="Contrast details">
        <span className={styles.overlayBody}>7.52:1 AAA across Light.</span>
      </Collapsible>
    </div>
  ),

  breadcrumbs: () => (
    <div className={styles.row}>
      <Breadcrumbs items={BREADCRUMB_ITEMS} />
    </div>
  ),

  pagination: () => (
    <div className={styles.paginationFrame}>
      <Pagination page={1} totalPages={2} siblingCount={0} onPageChange={NOOP} />
    </div>
  ),
} satisfies Partial<Record<ComponentId, () => ReactNode>>;
