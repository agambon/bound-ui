import { useState } from 'react';
import {
  Accordion,
  Breadcrumbs,
  Collapsible,
  Link,
  LinkButton,
  Pagination,
  Switch,
  ToggleGroup,
} from '@boundui/ui';
import {
  BUTTON_VARIANTS,
  LINK_VARIANTS,
  SIZES,
  type ButtonVariant,
  type ControlSize,
  type LinkVariant,
} from '@boundui/contracts/literals';
import { options, pick } from './options';
import { Controls, Readout, Stage } from './Stage';
import styles from './Specimens.module.css';

const BREADCRUMB_ITEMS = [
  { label: 'Home', href: '/' },
  { label: 'Components', href: '/components/' },
  { label: 'Breadcrumbs' },
] as const;

const ACCORDION_ITEMS = [
  {
    value: 'protected',
    title: 'Which tokens are protected from brand overrides?',
    summary: '159 tokens',
    badge: { label: 'Locked', tone: 'info' as const },
    content: (
      <p>
        Text inks, focus rings, status pairs, and interactive borders stay locked to verified OKLCH
        contrast targets across Light, Dark, and High contrast themes.
      </p>
    ),
  },
  {
    value: 'closed-props',
    title: 'Why do components reject className and style props?',
    summary: '43 components',
    badge: { label: 'Enforced', tone: 'success' as const },
    content: (
      <p>
        Closed prop contracts keep layout and spacing on governed tokens so AI edits and feature
        branches cannot introduce one-off drift.
      </p>
    ),
  },
  {
    value: 'contrast',
    title: 'How are WCAG and APCA contrast pairs checked?',
    summary: '388 pairs',
    badge: { label: 'Passing', tone: 'success' as const },
    content: (
      <p>
        Every foreground and background pair in the manifest is measured at build time against WCAG
        2.1 ratios and APCA lightness contrast before packages publish.
      </p>
    ),
  },
] as const;

export function LinkSpecimen() {
  const [variant, setVariant] = useState<LinkVariant>('inline');
  const [external, setExternal] = useState(false);

  return (
    <>
      <Controls>
        <ToggleGroup
          label="Variant"
          size="sm"
          options={options(LINK_VARIANTS)}
          value={variant}
          onValueChange={pick(LINK_VARIANTS, setVariant)}
        />
        <Switch label="External" checked={external} onCheckedChange={setExternal} />
      </Controls>
      <Stage label="Link specimen">
        <Link href="/tokens/" variant={variant} external={external}>
          Browse token manifest
        </Link>
        <Link href="#specimen-heading" variant={variant} external={external}>
          Jump to playground
        </Link>
      </Stage>
    </>
  );
}

export function LinkButtonSpecimen() {
  const [variant, setVariant] = useState<ButtonVariant>('primary');
  const [size, setSize] = useState<ControlSize>('md');
  const [external, setExternal] = useState(false);
  const [fullWidth, setFullWidth] = useState(false);

  return (
    <>
      <Controls>
        <ToggleGroup
          label="Variant"
          size="sm"
          options={options(BUTTON_VARIANTS)}
          value={variant}
          onValueChange={pick(BUTTON_VARIANTS, setVariant)}
        />
        <ToggleGroup
          label="Size"
          size="sm"
          options={options(SIZES)}
          value={size}
          onValueChange={pick(SIZES, setSize)}
        />
        <Switch label="Full width" checked={fullWidth} onCheckedChange={setFullWidth} />
        <Switch label="External" checked={external} onCheckedChange={setExternal} />
      </Controls>
      <Stage label="LinkButton specimen">
        <div className={fullWidth ? styles.formColumn : undefined}>
          <LinkButton
            href="/tokens/"
            variant={variant}
            size={size}
            fullWidth={fullWidth}
            external={external}
          >
            Explore tokens
          </LinkButton>
        </div>
      </Stage>
    </>
  );
}

export function BreadcrumbsSpecimen() {
  return (
    <Stage label="Breadcrumbs specimen">
      <Breadcrumbs items={BREADCRUMB_ITEMS} />
    </Stage>
  );
}

export function PaginationSpecimen() {
  const [page, setPage] = useState(3);
  const [linkMode, setLinkMode] = useState(false);

  return (
    <>
      <Controls>
        <Switch label="Link mode (hrefForPage)" checked={linkMode} onCheckedChange={setLinkMode} />
      </Controls>
      <Stage label="Pagination specimen">
        {linkMode ? (
          <Pagination page={page} totalPages={12} hrefForPage={(target) => `#page-${target}`} />
        ) : (
          <Pagination page={page} totalPages={12} onPageChange={setPage} />
        )}
      </Stage>
      <Readout>
        {linkMode
          ? `Page ${page} of 12 (link mode: anchor href="#page-${page}")`
          : `Active page: ${page} of 12`}
      </Readout>
    </>
  );
}

export function AccordionSpecimen() {
  const [multiple, setMultiple] = useState(false);

  return (
    <>
      <Controls>
        <Switch label="Allow multiple" checked={multiple} onCheckedChange={setMultiple} />
      </Controls>
      <Stage label="Accordion specimen">
        <div className={styles.fill}>
          <Accordion items={ACCORDION_ITEMS} defaultValue={['protected']} multiple={multiple} />
        </div>
      </Stage>
    </>
  );
}

export function CollapsibleSpecimen() {
  return (
    <Stage label="Collapsible specimen">
      <div className={styles.fill}>
        <Collapsible trigger="Show contrast details">
          <dl className={styles.facts}>
            <div>
              <dt>Pair</dt>
              <dd>
                <code>--bound-action-primary-fg</code> on <code>--bound-action-primary-bg</code>
              </dd>
            </div>
            <div>
              <dt>WCAG 2.1</dt>
              <dd>7.52:1 (AAA)</dd>
            </div>
            <div>
              <dt>APCA</dt>
              <dd>Lc -90.5 in Light</dd>
            </div>
          </dl>
        </Collapsible>
      </div>
    </Stage>
  );
}
