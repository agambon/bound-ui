import fs from 'node:fs';
import path from 'node:path';
import { LocalComponentContractSchema } from '@boundui/contracts/schemas';

export interface ScaffoldComponentOptions {
  readonly cwd: string;
  /** PascalCase component name (for example "StatusBanner"). */
  readonly name: string;
  /** Workspace-relative directory for local governed components (defaults to "src/components/governed"). */
  readonly localComponentsDir?: string | undefined;
  /** Optional Base UI primitive path (for example "@base-ui/react/collapsible"). */
  readonly baseUiPrimitive?: string | undefined;
  readonly force?: boolean | undefined;
}

export interface ScaffoldComponentResult {
  readonly id: string;
  readonly displayName: string;
  readonly directory: string;
  readonly files: readonly string[];
}

const PASCAL_CASE_RE = /^[A-Z][A-Za-z0-9]*$/;

function toKebabCase(pascal: string): string {
  return pascal
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

/**
 * Generates a governed local component bundle (`.tsx`, `.module.css`, `.contract.json`, `.test.tsx`)
 * inside `localComponentsDir` so consumer apps can wrap custom or excluded Base UI primitives while
 * keeping MCP discovery and `@boundui/lint` governance intact.
 */
export function scaffoldLocalComponent(options: ScaffoldComponentOptions): ScaffoldComponentResult {
  const displayName = options.name.trim();
  if (!PASCAL_CASE_RE.test(displayName)) {
    throw new Error(
      `Component name "${options.name}" must be PascalCase letters and digits (for example "StatusBanner").`,
    );
  }
  const id = toKebabCase(displayName);
  const relDir = (options.localComponentsDir ?? 'src/components/governed')
    .replace(/\\/g, '/')
    .replace(/\/+$/, '');
  const targetDir = path.resolve(options.cwd, relDir, id);
  const importPath = `./${relDir}/${id}/${displayName}`;

  const contract = LocalComponentContractSchema.parse({
    id,
    displayName,
    group: 'local',
    importPath,
    ...(options.baseUiPrimitive ? { baseUiPrimitive: options.baseUiPrimitive } : {}),
    backing: { kind: 'native', element: 'section' },
    requiresLabel: false,
    summary: `Local governed ${displayName} component styled strictly with Bound UI tokens.`,
    whenToUse: `Use ${displayName} for app-specific workflows that do not map to a core @boundui/ui component.`,
    whenNotToUse:
      'Do not duplicate an existing @boundui/ui primitive; prefer core primitives first.',
    compileTimeGuards: [
      'No className or style prop on the public interface so visual styling stays token-bound.',
    ],
    props: [
      {
        name: 'title',
        type: 'string',
        required: true,
        description: `Heading displayed inside ${displayName}.`,
      },
      {
        name: 'children',
        type: 'ReactNode',
        required: false,
        description: 'Optional body content.',
      },
    ],
    keyboardMap: [{ key: 'Tab', effect: 'Moves focus through any interactive children.' }],
    guidance: [
      {
        doText: 'Keep all colors, spacing, radii, and motion tied to --bound-* tokens.',
        dontText: 'Expose raw className or style overrides to call sites.',
      },
    ],
    usageExample: `import { ${displayName} } from '${importPath}';\n\nexport function Example() {\n  return <${displayName} title="Overview">Content</${displayName}>;\n}`,
  });

  const tsxSource = [
    `import type { ReactNode } from 'react';`,
    `import styles from './${displayName}.module.css';`,
    ``,
    `export interface ${displayName}Props {`,
    `  title: string;`,
    `  children?: ReactNode | undefined;`,
    `}`,
    ``,
    `export function ${displayName}({ title, children }: ${displayName}Props) {`,
    `  return (`,
    `    <section className={styles.root}>`,
    `      <h3 className={styles.title}>{title}</h3>`,
    `      {children ? <div className={styles.body}>{children}</div> : null}`,
    `    </section>`,
    `  );`,
    `}`,
    ``,
  ].join('\n');

  const cssSource = [
    `.root {`,
    `  display: grid;`,
    `  gap: var(--bound-space-2);`,
    `  padding: var(--bound-space-4);`,
    `  border: var(--bound-border-width) solid var(--bound-border-default);`,
    `  border-radius: var(--bound-radius-lg);`,
    `  background: var(--bound-surface-elevated);`,
    `}`,
    ``,
    `.title {`,
    `  margin: var(--bound-space-0);`,
    `  font-size: var(--bound-text-base);`,
    `  font-weight: var(--bound-weight-semibold);`,
    `  color: var(--bound-text-primary);`,
    `}`,
    ``,
    `.body {`,
    `  font-size: var(--bound-text-sm);`,
    `  color: var(--bound-text-secondary);`,
    `}`,
    ``,
  ].join('\n');

  const testSource = [
    `import { describe, expect, it } from 'vitest';`,
    `import { ${displayName} } from './${displayName}';`,
    ``,
    `describe('${displayName}', () => {`,
    `  it('exports a governed React component', () => {`,
    `    expect(typeof ${displayName}).toBe('function');`,
    `  });`,
    `});`,
    ``,
  ].join('\n');

  const planned: readonly [string, string][] = [
    [`${displayName}.tsx`, tsxSource],
    [`${displayName}.module.css`, cssSource],
    [`${id}.contract.json`, `${JSON.stringify(contract, null, 2)}\n`],
    [`${displayName}.test.tsx`, testSource],
  ];

  if (!options.force) {
    for (const [fileName] of planned) {
      const target = path.join(targetDir, fileName);
      if (fs.existsSync(target)) {
        throw new Error(
          `Refusing to overwrite existing file ${path.relative(options.cwd, target)}. Pass --force to overwrite.`,
        );
      }
    }
  }

  fs.mkdirSync(targetDir, { recursive: true });
  const written: string[] = [];
  for (const [fileName, content] of planned) {
    const target = path.join(targetDir, fileName);
    fs.writeFileSync(target, content, 'utf8');
    written.push(path.relative(options.cwd, target).replace(/\\/g, '/'));
  }

  return {
    id,
    displayName,
    directory: path.relative(options.cwd, targetDir).replace(/\\/g, '/'),
    files: written,
  };
}
