import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  ALL_TOKEN_NAMES,
  CSS_LAYER_NAMES as TOKEN_CSS_LAYER_NAMES,
  CSS_LAYER_ORDER as TOKEN_CSS_LAYER_ORDER,
} from '@boundui/tokens';
import { SITE_CONFIG } from '../../../site.config';
import { EXCLUDED_PRIMITIVES, PLANNED_BASE_UI_ENTRIES } from '../src/data/excluded-primitives.js';
import {
  BREAKPOINT_NAMES,
  BREAKPOINT_REM_VALUES,
  BREAKPOINTS,
  COMPONENT_GROUP_IDS,
  COMPONENT_GROUP_META,
  COMPONENT_IDS,
  CSS_LAYER_NAMES,
  CSS_LAYER_ORDER,
  ESLINT_ONLY_RULE_IDS,
  FIXABLE_STYLELINT_RULE_IDS,
  LINT_RULE_IDS,
  MOTION_MODES,
  MOTION_PREFERENCES,
  STYLELINT_RULE_IDS,
  type ComponentId,
} from '../src/literals/index.js';
import {
  BoundGuardConfigSchema,
  ContractsManifestSchema,
  TokenManifestSchema,
} from '../src/schemas/index.js';

const PACKAGE_DIR = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(PACKAGE_DIR, 'dist');
const REPO_DIR = path.resolve(PACKAGE_DIR, '..', '..');
const ORIGIN = SITE_CONFIG.origin.replace(/\/+$/, '');

function readFile(full: string): string {
  if (!fs.existsSync(full)) {
    throw new Error(`${full} is missing; run npm run build:tokens && npm run build:contracts.`);
  }
  return fs.readFileSync(full, 'utf8');
}

const contracts = ContractsManifestSchema.parse(
  JSON.parse(readFile(path.join(DIST_DIR, 'contracts.json'))),
);

// Mirrors the public hygiene check: code is exempt, prose must not use em, en, or spaced hyphen dashes.
const EM_EN_DASH = /[—–]/;
const PROSE_SPACED_HYPHEN = /(?<=[\p{L}.,;:!?)]) - (?=[\p{L}])/u;
const stripCode = (text: string) => text.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]+`/g, ' ');

describe('contracts manifest', () => {
  it('lists all 45 component ids in order and passes ContractsManifestSchema', () => {
    expect(contracts.components.map((c) => c.id)).toEqual([...COMPONENT_IDS]);
    expect(COMPONENT_IDS).toHaveLength(45);
    const uiPkg = JSON.parse(readFile(path.join(REPO_DIR, 'packages', 'ui', 'package.json'))) as {
      dependencies: Record<string, string>;
    };
    expect(contracts.baseUiVersion).toBe(uiPkg.dependencies['@base-ui/react']);
  });

  it('gives every contract props, guards, guidance, and an @boundui/ui usage example', () => {
    for (const contract of contracts.components) {
      expect(contract.props.length, contract.id).toBeGreaterThan(0);
      expect(contract.compileTimeGuards.length, contract.id).toBeGreaterThan(0);
      expect(contract.guidance.length, contract.id).toBeGreaterThan(0);
      expect(contract.usageExample, contract.id).toContain(`from '${contract.importPath}'`);
    }
  });

  it('keeps every prose field free of em dashes, en dashes, and spaced hyphens', () => {
    for (const contract of contracts.components) {
      const prose = [
        contract.summary,
        contract.whenToUse,
        contract.whenNotToUse,
        ...contract.compileTimeGuards,
        ...contract.props.map((p) => p.description),
        ...contract.keyboardMap.map((k) => k.effect),
        ...contract.guidance.flatMap((g) => [g.doText, g.dontText]),
      ];
      for (const text of prose) {
        expect(EM_EN_DASH.test(text), `${contract.id}: ${text}`).toBe(false);
        expect(PROSE_SPACED_HYPHEN.test(text), `${contract.id}: ${text}`).toBe(false);
      }
    }
    for (const excluded of contracts.excludedPrimitives) {
      for (const text of [excluded.reason, excluded.useInstead]) {
        expect(EM_EN_DASH.test(text), `${excluded.entry}: ${text}`).toBe(false);
        expect(PROSE_SPACED_HYPHEN.test(text), `${excluded.entry}: ${text}`).toBe(false);
      }
    }
  });

  it('assigns valid catalog groups, accurate requiresLabel flags, and backing/baseUiPrimitive parity', () => {
    expect(Object.keys(COMPONENT_GROUP_META)).toEqual([...COMPONENT_GROUP_IDS]);
    const validGroups = new Set<string>(COMPONENT_GROUP_IDS);

    for (const contract of contracts.components) {
      expect(validGroups.has(contract.group), `${contract.id} group`).toBe(true);
      const hasRequiredLabel = contract.props.some((p) => p.name === 'label' && p.required);
      expect(contract.requiresLabel, `${contract.id} requiresLabel`).toBe(hasRequiredLabel);

      if (contract.backing.kind === 'base-ui') {
        const expectedPrimitive = contract.backing.note
          ? `@base-ui/react/${contract.backing.entries[0]} ${contract.backing.note}`
          : `@base-ui/react/${contract.backing.entries[0]}`;
        expect(contract.baseUiPrimitive, `${contract.id} baseUiPrimitive`).toBe(expectedPrimitive);
      } else {
        expect(contract.baseUiPrimitive, `${contract.id} native primitive`).toMatch(/^None \(/);
        expect(contract.baseUiPrimitive, `${contract.id} native element`).toContain(
          contract.backing.element,
        );
      }
    }

    const labelRequiredIds = contracts.components.filter((c) => c.requiresLabel).map((c) => c.id);
    expect(labelRequiredIds).toEqual([
      'icon-button',
      'tag-group',
      'input',
      'textarea',
      'checkbox',
      'switch',
      'select',
      'combobox',
      'multi-select',
      'file-upload',
      'date-picker',
      'date-range-picker',
      'toggle-group',
      'radio-group',
      'checkbox-group',
      'number-field',
      'slider',
      'progress',
      'spinner',
    ]);

    const replaced = Object.fromEntries(
      contracts.components.filter((c) => c.replaces !== undefined).map((c) => [c.id, c.replaces]),
    );
    expect(replaced).toEqual({
      button: { element: 'button' },
      input: { element: 'input' },
      textarea: { element: 'textarea' },
      checkbox: { element: 'input', inputTypes: ['checkbox'] },
      select: { element: 'select' },
      dialog: { element: 'dialog' },
      table: { element: 'table' },
      'radio-group': { element: 'input', inputTypes: ['radio'] },
      fieldset: { element: 'fieldset' },
      slider: { element: 'input', inputTypes: ['range'] },
      collapsible: { element: 'details' },
      progress: { element: 'progress' },
      separator: { element: 'hr' },
    });

    const tableEnter = contracts.components
      .find((c) => c.id === 'table')
      ?.keyboardMap.find((k) => k.key === 'Enter');
    expect(tableEnter?.effect).toContain('supplied by the consumer');
  });
});

describe('Base UI 1.10.0 primitive export parity', () => {
  const baseUiPkg = JSON.parse(
    readFile(path.join(REPO_DIR, 'node_modules', '@base-ui', 'react', 'package.json')),
  ) as { exports: Record<string, unknown> };

  const NON_PRIMITIVE_EXPORTS = new Set([
    'csp-provider',
    'direction-provider',
    'merge-props',
    'types',
    'unstable-use-media-query',
    'use-render',
  ]);

  const publicBaseUiPrimitives = Object.keys(baseUiPkg.exports)
    .filter(
      (key) => key.startsWith('./') && key !== './package.json' && !key.startsWith('./internals/'),
    )
    .map((key) => key.slice(2))
    .filter((entry) => !NON_PRIMITIVE_EXPORTS.has(entry))
    .sort();

  it('publishes EXCLUDED_PRIMITIVES in contracts.json with valid Base UI exports and zero overlap', () => {
    expect(contracts.excludedPrimitives).toEqual(EXCLUDED_PRIMITIVES);

    const wrappedEntries = new Set(
      contracts.components.flatMap((c) => (c.backing.kind === 'base-ui' ? c.backing.entries : [])),
    );
    const excludedEntries = new Set(contracts.excludedPrimitives.map((e) => e.entry));
    const plannedEntries = new Set<string>(PLANNED_BASE_UI_ENTRIES);

    expect(excludedEntries.size).toBe(contracts.excludedPrimitives.length);
    expect(wrappedEntries.has('toggle')).toBe(true);
    expect(wrappedEntries.has('toggle-group')).toBe(true);

    for (const entry of wrappedEntries) {
      expect(baseUiPkg.exports, `wrapped entry ${entry}`).toHaveProperty(`./${entry}`);
      expect(excludedEntries.has(entry), `overlap wrapped/excluded: ${entry}`).toBe(false);
      expect(plannedEntries.has(entry), `overlap wrapped/planned: ${entry}`).toBe(false);
    }

    for (const entry of excludedEntries) {
      expect(baseUiPkg.exports, `excluded entry ${entry}`).toHaveProperty(`./${entry}`);
      expect(plannedEntries.has(entry), `overlap excluded/planned: ${entry}`).toBe(false);
    }

    for (const entry of plannedEntries) {
      expect(baseUiPkg.exports, `planned entry ${entry}`).toHaveProperty(`./${entry}`);
    }

    const accountedFor = [
      ...new Set([...wrappedEntries, ...excludedEntries, ...plannedEntries]),
    ].sort();
    expect(accountedFor).toEqual(publicBaseUiPrimitives);
  });
});

describe('contract props match the public @boundui/ui interfaces', () => {
  // Interfaces whose members make up each contract's props table.
  const SOURCES: Record<ComponentId, readonly string[]> = {
    button: ['ButtonProps'],
    'icon-button': ['IconButtonProps'],
    badge: ['BadgeProps'],
    'tag-group': ['TagGroupProps'],
    alert: ['AlertProps'],
    'empty-state': ['EmptyStateProps'],
    field: ['FieldProps'],
    input: ['InputProps'],
    textarea: ['TextareaProps'],
    checkbox: ['CheckboxProps'],
    switch: ['SwitchProps'],
    select: ['SelectProps'],
    combobox: ['ComboboxProps'],
    'multi-select': ['MultiSelectProps'],
    'file-upload': ['FileUploadProps'],
    'date-picker': ['DatePickerProps'],
    'date-range-picker': ['DateRangePickerProps'],
    'toggle-group': ['ToggleGroupProps'],
    dialog: ['DialogProps'],
    'alert-dialog': ['AlertDialogProps'],
    drawer: ['DrawerProps'],
    'command-palette': ['CommandPaletteProps'],
    menu: ['MenuProps'],
    popover: ['PopoverProps'],
    tabs: ['TabsProps'],
    tooltip: ['TooltipProps'],
    toast: ['ToastProviderProps', 'ToastMessage'],
    table: ['TableProps'],
    link: ['LinkProps'],
    'link-button': ['LinkButtonProps'],
    breadcrumbs: ['BreadcrumbsProps'],
    pagination: ['PaginationProps'],
    'radio-group': ['RadioGroupProps'],
    'checkbox-group': ['CheckboxGroupProps'],
    fieldset: ['FieldsetProps'],
    'number-field': ['NumberFieldProps'],
    slider: ['SliderProps'],
    accordion: ['AccordionProps'],
    collapsible: ['CollapsibleProps'],
    progress: ['ProgressProps'],
    spinner: ['SpinnerProps'],
    skeleton: ['SkeletonProps'],
    avatar: ['AvatarProps'],
    card: ['CardProps'],
    separator: ['SeparatorProps'],
  };

  const uiSrcDir = path.join(REPO_DIR, 'packages', 'ui', 'src');
  const uiEntryFiles = ['index.ts', 'date-picker.ts'];
  const declarations = new Map<string, ts.Node>();
  const collectDeclarations = (sourceFile: ts.SourceFile) => {
    sourceFile.forEachChild((node) => {
      if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
        declarations.set(node.name.text, node);
      }
    });
  };
  for (const entryName of uiEntryFiles) {
    const entrySource = ts.createSourceFile(
      entryName,
      readFile(path.join(uiSrcDir, entryName)),
      ts.ScriptTarget.Latest,
    );
    collectDeclarations(entrySource);
    entrySource.forEachChild((node) => {
      if (
        !ts.isExportDeclaration(node) ||
        !node.moduleSpecifier ||
        !ts.isStringLiteral(node.moduleSpecifier)
      ) {
        return;
      }
      const spec = node.moduleSpecifier.text;
      if (!spec.startsWith('./')) return;
      const base = path.resolve(uiSrcDir, spec);
      const target = [`${base}.tsx`, `${base}.ts`].find((candidate) => fs.existsSync(candidate));
      if (target) {
        collectDeclarations(
          ts.createSourceFile(path.basename(target), readFile(target), ts.ScriptTarget.Latest),
        );
      }
    });
  }

  /** Flattens members to name -> required. Members of union arms are never individually required. */
  function members(node: ts.Node, inUnion = false, out = new Map<string, boolean>()) {
    if (ts.isInterfaceDeclaration(node) || ts.isTypeLiteralNode(node)) {
      for (const member of node.members) {
        if (!ts.isPropertySignature(member) || !ts.isIdentifier(member.name)) continue;
        const required = !inUnion && member.questionToken === undefined;
        out.set(member.name.text, (out.get(member.name.text) ?? false) || required);
      }
    } else if (ts.isTypeAliasDeclaration(node)) {
      members(node.type, inUnion, out);
    } else if (ts.isIntersectionTypeNode(node)) {
      for (const part of node.types) members(part, inUnion, out);
    } else if (ts.isParenthesizedTypeNode(node)) {
      members(node.type, inUnion, out);
    } else if (ts.isUnionTypeNode(node)) {
      for (const part of node.types) members(part, true, out);
    } else if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName)) {
      const target = declarations.get(node.typeName.text);
      if (target !== undefined) members(target, inUnion, out);
    }
    return out;
  }

  for (const contract of contracts.components) {
    it(`${contract.id} lists exactly the interface props with matching required flags`, () => {
      const expected = new Map<string, boolean>();
      for (const name of SOURCES[contract.id]) {
        const declaration = declarations.get(name);
        expect(declaration, `${name} in packages/ui/src/index.ts`).toBeDefined();
        if (declaration !== undefined) members(declaration, false, expected);
      }
      const actual = new Map(contract.props.map((p) => [p.name, p.required]));
      expect(Object.fromEntries(actual)).toEqual(Object.fromEntries(expected));
    });
  }
});

describe('generated Markdown and llms.txt', () => {
  const llms = readFile(path.join(DIST_DIR, 'llms.txt'));

  it.each(COMPONENT_IDS)('markdown/%s.md exists, covers every prop, and has clean prose', (id) => {
    const md = readFile(path.join(DIST_DIR, 'markdown', `${id}.md`));
    expect(md.trim().length).toBeGreaterThan(0);
    expect(EM_EN_DASH.test(md)).toBe(false);
    expect(PROSE_SPACED_HYPHEN.test(stripCode(md))).toBe(false);
    expect(md).toContain('```tsx');
    expect(md).toContain(`Live demo: ${ORIGIN}/components/${id}/.`);
    expect(md.trimEnd().endsWith(`[Full index (llms.txt)](${ORIGIN}/llms.txt)`)).toBe(true);
    const contract = contracts.components.find((c) => c.id === id);
    for (const prop of contract?.props ?? []) {
      expect(md, `${id} prop ${prop.name}`).toContain(`| \`${prop.name}\` |`);
    }
  });

  it('llms.txt lists routes, exports, rules, exclusions, optional links, and every contract mirror with clean prose', () => {
    expect(llms.trim().length).toBeGreaterThan(0);
    expect(EM_EN_DASH.test(llms)).toBe(false);
    expect(PROSE_SPACED_HYPHEN.test(stripCode(llms))).toBe(false);
    expect(llms).toContain('public npm registry');
    expect(llms).not.toContain('instead of installing');
    expect(llms).toContain('React 18.3 and 19');
    expect(llms).toContain('`@boundui/cli`');
    expect(llms).toContain('tokens build');
    expect(llms).toContain('--motion');
    expect(llms).toContain('protectedTokenGlobs');
    expect(llms).toContain('tokensManifest');
    expect(llms).toContain('`@boundui/tokens/tokens.tailwind.css`');
    expect(llms).toContain('`@boundui/tokens/tokens.unlayered.css`');
    expect(llms).toContain('`@boundui/tokens/theme-recipe`');
    expect(llms).toContain('`@boundui/tokens/build`');
    expect(llms).toContain(SITE_CONFIG.repoUrl);
    expect(llms).toContain('License: MIT.');
    for (const route of [
      '/',
      '/tokens/',
      '/tokens.dtcg.json',
      '/motion/',
      '/checker/',
      '/components/',
      '/create/',
      '/benchmarks/',
      '/docs/',
      '/docs.md',
    ]) {
      expect(llms).toContain(`(${ORIGIN}${route})`);
    }
    for (const id of COMPONENT_IDS) {
      expect(llms).toContain(`(${ORIGIN}/contracts/${id}.md)`);
    }
    for (const ruleId of LINT_RULE_IDS) {
      expect(llms).toContain(`\`${ruleId}\``);
    }
    for (const excluded of EXCLUDED_PRIMITIVES) {
      expect(llms).toContain(`\`@base-ui/react/${excluded.entry}\``);
    }
    const optionalSection = /## Optional\n\n([\s\S]*)$/.exec(llms)?.[1] ?? '';
    expect(optionalSection).toContain(`(${ORIGIN}/privacy/)`);
    expect(optionalSection).toContain(`(${ORIGIN}/agents.md)`);
  });

  it('llms.txt tells agents how to connect the AGENTS.md starter and the MCP server', () => {
    const section = /## Agent setup\n\n([\s\S]*?)\n\n## /.exec(llms)?.[1] ?? '';
    expect(section).toContain('npx @boundui/cli init --write');
    expect(section).toContain('PostToolUse');
    expect(section).toContain('`bound-hook`');
    expect(section).toContain(`(${ORIGIN}/agents.md)`);
    expect(section).toContain('`bound-guard.config.json`');
    for (const tool of [
      'list_components',
      'get_component_contract',
      'search_tokens',
      'validate_snippet',
    ]) {
      expect(section).toContain(`\`${tool}\``);
    }
  });
});

describe('token manifest', () => {
  it('passes TokenManifestSchema and preserves motion metadata and motionProofs on round-trip', () => {
    const tokensDist = path.join(REPO_DIR, 'packages', 'tokens', 'dist', 'tokens.manifest.json');
    const raw = JSON.parse(readFile(tokensDist)) as Record<string, unknown>;
    const manifest = TokenManifestSchema.parse(raw);
    expect(manifest).toEqual(raw);
    expect(manifest.tokens).toHaveLength(ALL_TOKEN_NAMES.length);

    const motionTokens = manifest.tokens.filter((t) => t.category === 'motion');
    expect(motionTokens).toHaveLength(19);
    for (const token of motionTokens) {
      expect(token.motion, token.name).toBeDefined();
      expect(token.motion?.reducedValue.length, token.name).toBeGreaterThan(0);
      expect(token.motion?.noneValue.length, token.name).toBeGreaterThan(0);
    }

    const springs = motionTokens.filter((t) => t.motion?.kind === 'spring');
    expect(springs.map((t) => t.name).sort()).toEqual([
      '--bound-ease-spring',
      '--bound-ease-spring-snappy',
    ]);
    for (const spring of springs) {
      expect(spring.motion?.cssLinear, spring.name).toMatch(/^linear\(0, .+, 1\)$/);
      expect(spring.motion?.spring?.settlingMs, spring.name).toBeGreaterThan(0);
    }

    expect(manifest.motionProofs).toHaveLength(8);
    expect(manifest.motionProofs.every((proof) => proof.passed)).toBe(true);
  });
});

describe('bound-guard config schema', () => {
  const repoConfig = JSON.parse(readFile(path.join(REPO_DIR, 'bound-guard.config.json'))) as Record<
    string,
    unknown
  >;

  it('accepts the repository config, with or without a $schema reference', () => {
    expect(BoundGuardConfigSchema.safeParse(repoConfig).success).toBe(true);
    const withSchema = {
      $schema: './packages/contracts/dist/bound-guard.schema.json',
      ...repoConfig,
    };
    expect(BoundGuardConfigSchema.safeParse(withSchema).success).toBe(true);
  });

  it('rejects a misspelled key instead of ignoring it', () => {
    const { governedAppGlobs, ...rest } = repoConfig;
    const result = BoundGuardConfigSchema.safeParse({ ...rest, governedAppGlob: governedAppGlobs });
    expect(result.success).toBe(false);
  });

  it('accepts optional rules overrides and rejects unknown rule IDs or levels', () => {
    expect(
      BoundGuardConfigSchema.safeParse({
        ...repoConfig,
        rules: {
          'bound/no-physical-direction': 'error',
          'bound/no-arbitrary-breakpoint': 'off',
          'bound/no-raw-vh': 'warn',
          'bound/no-arbitrary-motion': 'error',
          'bound/no-layout-animation': 'warn',
          'bound/require-reduced-motion': 'off',
        },
      }).success,
    ).toBe(true);
    expect(
      BoundGuardConfigSchema.safeParse({
        ...repoConfig,
        rules: { 'bound/no-such-rule': 'error' },
      }).success,
    ).toBe(false);
    expect(
      BoundGuardConfigSchema.safeParse({
        ...repoConfig,
        rules: { 'bound/no-raw-vh': 'strict' },
      }).success,
    ).toBe(false);
  });

  it('emits a draft 2020-12 JSON Schema that closes unknown keys and uses only standard keywords', () => {
    const schema = JSON.parse(readFile(path.join(DIST_DIR, 'bound-guard.schema.json'))) as {
      $schema: string;
      additionalProperties: unknown;
      required: string[];
      properties: Record<string, unknown>;
    };
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.additionalProperties).toBe(false);
    expect(Object.keys(schema.properties)).toContain('$schema');
    expect(Object.keys(schema.properties)).toContain('rules');
    expect(schema.required).not.toContain('$schema');
    expect(schema.required).not.toContain('rules');
    expect(schema.required.sort()).toEqual(
      Object.keys(repoConfig)
        .filter((k) => k !== '$schema' && k !== 'rules')
        .sort(),
    );
    // Strict validators such as Ajv reject unknown "format" values, so none may leak from Zod.
    expect(JSON.stringify(schema)).not.toMatch(/"format":/);
  });

  it('exports canonical CSS layers, breakpoints, motion literals, and lint rule partitions', () => {
    expect(CSS_LAYER_NAMES).toBe(TOKEN_CSS_LAYER_NAMES);
    expect(CSS_LAYER_ORDER).toBe(TOKEN_CSS_LAYER_ORDER);
    expect(BREAKPOINT_NAMES).toEqual(['sm', 'md', 'lg', 'xl']);
    expect(BREAKPOINTS).toEqual({ sm: '40rem', md: '48rem', lg: '64rem', xl: '75rem' });
    expect(BREAKPOINT_REM_VALUES).toEqual({ sm: 40, md: 48, lg: 64, xl: 75 });
    expect(MOTION_MODES).toEqual(['full', 'reduced', 'none']);
    expect(MOTION_PREFERENCES).toEqual(['system', 'full', 'reduced']);
    expect(LINT_RULE_IDS).toHaveLength(16);
    expect(STYLELINT_RULE_IDS).toHaveLength(13);
    expect(ESLINT_ONLY_RULE_IDS).toHaveLength(3);
    expect(FIXABLE_STYLELINT_RULE_IDS).toHaveLength(5);
    expect([...STYLELINT_RULE_IDS, ...ESLINT_ONLY_RULE_IDS].sort()).toEqual(
      [...LINT_RULE_IDS].sort(),
    );
    const stylelintSet = new Set<string>(STYLELINT_RULE_IDS);
    for (const ruleId of ESLINT_ONLY_RULE_IDS) {
      expect(stylelintSet.has(ruleId)).toBe(false);
    }
    for (const ruleId of FIXABLE_STYLELINT_RULE_IDS) {
      expect(stylelintSet.has(ruleId)).toBe(true);
    }
  });
});

describe('zod runtime configuration', () => {
  it('leaves zod in jitless mode after the schemas module loads', () => {
    expect(z.config().jitless).toBe(true);
  });
});
