import agentsExample from '../../../../examples/AGENTS.md?raw';
import appCssExample from '../../../../examples/app.css?raw';
import claudeHooksExample from '../../../../examples/claude-hooks.json?raw';
import eslintAgentExample from '../../../../examples/eslint.agent.config.example.mjs?raw';
import eslintExample from '../../../../examples/eslint.config.example.mjs?raw';
import mcpExample from '../../../../examples/mcp.json?raw';
import stylelintExample from '../../../../examples/stylelint.config.example.mjs?raw';
import tailwindV4Example from '../../../../examples/tailwind-v4.css?raw';
import { highlight } from './shiki';

// Server only. Pre-renders every code block on /docs/ through Shiki at build time.
export interface DocsSnippets {
  readonly quickstart: string;
  readonly layers: string;
  readonly tailwindLayers: string;
  readonly composition: string;
  readonly formTableRecipes: string;
  readonly routerLink: string;
  readonly rtlExample: string;
  readonly componentMapOverride: string;
  readonly rulesOverride: string;
  readonly eslint: string;
  readonly eslintAgent: string;
  readonly stylelint: string;
  readonly baseline: string;
  readonly codemodRun: string;
  readonly codemodDiff: string;
  readonly dtcg: string;
  readonly motionTokens: string;
  readonly motionJs: string;
  readonly themeInit: string;
  readonly themeStore: string;
  readonly mcpConfig: string;
  readonly claudeHooks: string;
  readonly agents: string;
}

const QUICKSTART_SOURCE = `# 1. Install runtime components and verified tokens
npm install @boundui/ui @boundui/tokens

# 2. Install lint rules, local MCP server, CLI, and linters
npm install -D @boundui/lint @boundui/mcp @boundui/cli eslint stylelint

# 3. Preview and write bound-guard.config.json, .mcp.json, .claude/settings.json, and AGENTS.md
npx @boundui/cli init
npx @boundui/cli init --write

# 4. Compile a custom brand theme exported from boundui.com/create/ (optional --motion motion.tokens.json)
npx @boundui/cli tokens build --theme bound.theme.json --out src/styles/bound-tokens`;

const COMPOSITION_SOURCE = `import { Dialog, Field, Input } from '@boundui/ui';

// Base UI owns focus trapping, Escape handling, and ARIA wiring.
// @boundui/ui owns the prop contract and token styling, with no className escape hatch.
<Dialog
  title="Rename token set"
  trigger="Rename"
  footer={{ primaryAction: { label: 'Save', type: 'submit', form: 'rename-form' } }}
>
  <form id="rename-form" onSubmit={handleSubmit}>
    <Field description="Lowercase words joined by hyphens." required>
      <Input label="Name" value={name} onValueChange={setName} />
    </Field>
  </form>
</Dialog>`;

const FORM_TABLE_RECIPES_SOURCE = `// 1. React Hook Form: wire controlled values, errors, and refs directly into Field + Input.
<Controller
  name="email"
  control={control}
  render={({ field, fieldState }) => (
    <Field error={fieldState.error?.message} required>
      <Input
        ref={field.ref}
        label="Work email"
        type="email"
        value={field.value}
        onValueChange={field.onChange}
        onBlur={field.onBlur}
      />
    </Field>
  )}
/>

// 2. TanStack Table + icon-only row Menu with a divider before destructive actions.
<Table caption="Team members" stickyHeader>
  <thead>{/* render table.getHeaderGroups() */}</thead>
  <tbody>
    {table.getRowModel().rows.map((row) => (
      <tr key={row.id}>
        {/* render row.getVisibleCells() */}
        <td>
          <Menu
            trigger={<MoreIcon />}
            triggerIconOnly
            triggerLabel={\`Actions for \${row.original.name}\`}
            triggerVariant="ghost"
            align="end"
            items={[
              { id: 'edit', label: 'Edit role', onSelect: () => edit(row.original) },
              { id: 'remove', label: 'Remove', tone: 'danger', separatorBefore: true, onSelect: () => remove(row.original) },
            ]}
          />
        </td>
      </tr>
    ))}
  </tbody>
</Table>`;

const ROUTER_LINK_SOURCE = `'use client';
// app/providers.tsx
import NextLink from 'next/link';
import { ThemeProvider, type BoundLinkRenderProps } from '@boundui/ui';

function AppLink({ href, className, children, ...rest }: BoundLinkRenderProps) {
  return (
    <NextLink href={href} className={className} {...rest}>
      {children}
    </NextLink>
  );
}

export function AppRoot({ children }: { children: React.ReactNode }) {
  return <ThemeProvider linkComponent={AppLink}>{children}</ThemeProvider>;
}`;

const RTL_EXAMPLE_SOURCE = `import { Drawer, ThemeProvider } from '@boundui/ui';

// Set dir="rtl" on <html> for full pages; use ThemeProvider dir for scoped subtrees.
export function ArabicPreview({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <ThemeProvider dir="rtl" scoped>
      <Drawer side="end" title="Details" open={open} onOpenChange={onOpenChange}>
        <p>Logical side="end" (the default) docks to the inline end edge in both LTR and RTL.</p>
      </Drawer>
    </ThemeProvider>
  );
}`;

const COMPONENT_MAP_OVERRIDE_SOURCE = `{
  "componentMap": {
    "hr": false,
    "button": { "component": "AppButton", "importPath": "@acme/ui" }
  }
}`;

const RULES_OVERRIDE_SOURCE = `{
  "rules": {
    "bound/no-physical-direction": "warn",
    "bound/no-raw-vh": "off"
  }
}`;

const BASELINE_SOURCE = `import fs from 'node:fs';
import stylelint from 'stylelint';
import {
  diffAgainstBaseline,
  entriesFromStylelintResults,
  parseBaseline,
} from '@boundui/lint/baseline';

const { results } = await stylelint.lint({ files: 'src/**/*.css' });
const baseline = parseBaseline(fs.readFileSync('stylelint-baseline.json', 'utf8'));
const diff = diffAgainstBaseline(entriesFromStylelintResults(results), baseline, process.cwd());

console.log(\`\${diff.resolvedCount} baselined violations fixed, \${diff.remainingBaselineCount} left\`);
if (diff.newViolations.length > 0) process.exit(1);`;

const CODEMOD_RUN_SOURCE = `# Preview every change without writing
node scripts/codemods/migrate-v2.mjs src

# Apply the edits
node scripts/codemods/migrate-v2.mjs --write src`;

const CODEMOD_DIFF_SOURCE = `// v1
<Button intent="danger" onClick={revoke}>Revoke key</Button>

// v2, after the codemod
<Button variant="destructive" onClick={revoke}>Revoke key</Button>`;

const DTCG_SOURCE = `{
  "action": {
    "primary": {
      "bg": {
        "$type": "color",
        "$value": { "colorSpace": "oklch", "components": [0.442, 0.078, 224], "alpha": 1 },
        "$description": "Primary action background.",
        "$extensions": {
          "bound.tier": "protected",
          "bound.modes": { "dark": { "...": "..." }, "light-contrast": { "...": "..." }, "dark-contrast": { "...": "..." } }
        }
      }
    }
  }
}`;

const MOTION_TOKENS_SOURCE = `{
  "duration": {
    "spring": {
      "$type": "duration",
      "$value": { "value": 330, "unit": "ms" },
      "$extensions": {
        "bound.tier": "protected",
        "bound.springDurationOf": "ease.spring",
        "bound.modes": { "reduced": { "value": 0, "unit": "ms" }, "none": { "value": 0, "unit": "ms" } }
      }
    }
  },
  "ease": {
    "spring": {
      "$type": "cubicBezier",
      "$value": [0.22, 1, 0.36, 1],
      "$extensions": {
        "bound.tier": "protected",
        "bound.spring": { "stiffness": 380, "damping": 26, "mass": 1 },
        "bound.modes": { "reduced": [0, 0, 0.2, 1], "none": [0, 0, 0.2, 1] }
      }
    }
  }
}`;

const MOTION_JS_SOURCE = `import {
  BOUND_MOTION_SPRINGS,
  resolveMotionForElement,
  selectMotionTransition,
} from '@boundui/tokens/motion';

// Reads inherited --bound-motion-enabled on the target subtree, then OS prefers-reduced-motion.
export function animateSurface(el: HTMLElement) {
  const { reduced } = resolveMotionForElement(el);
  const transition = selectMotionTransition(BOUND_MOTION_SPRINGS.spring, el);

  // Web Animations API (uses compiled 25-stop CSS linear() in full mode, 0ms in reduced/none)
  el.animate(
    reduced
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, transform: 'translateY(12px) scale(0.97)' }, { opacity: 1, transform: 'none' }],
    { duration: transition.waapi.duration, easing: transition.waapi.easing },
  );

  // Or pass transition.motionReact directly to motion/react:
  // <motion.div transition={transition.motionReact} />
}`;

const THEME_INIT_SOURCE = `// Next.js App Router reference starter (app/layout.tsx): server-safe, React-free, pinned CSP hash.
import { THEME_INIT_SCRIPT } from '@boundui/ui/theme-script';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <meta
          name="theme-color"
          content="#f4f7f9"
          data-light="#f4f7f9"
          data-dark="#12161b"
          data-light-contrast="#eef0f3"
          data-dark-contrast="#090b0e"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}`;

const THEME_STORE_SOURCE = `'use client';
import { Button, ToggleGroup } from '@boundui/ui';
import {
  isDensityMode,
  isMotionPreference,
  isThemePreference,
  setContrastPreference,
  setDensity,
  setMotionPreference,
  setThemePreference,
  useDensity,
  useMotionPreference,
  useResolvedColorScheme,
  useResolvedContrast,
} from '@boundui/ui/theme';

export function AppearanceControls() {
  const scheme = useResolvedColorScheme();
  const contrast = useResolvedContrast();
  const density = useDensity();
  const motion = useMotionPreference();

  return (
    <>
      <ToggleGroup
        label="Color scheme"
        value={scheme}
        onValueChange={(value) => isThemePreference(value) && setThemePreference(value)}
        options={[
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
      />
      <Button
        variant={contrast === 'high' ? 'primary' : 'secondary'}
        ariaPressed={contrast === 'high'}
        onClick={() => setContrastPreference(contrast === 'high' ? 'standard' : 'high')}
      >
        High contrast
      </Button>
      <ToggleGroup
        label="Density"
        value={density}
        onValueChange={(value) => isDensityMode(value) && setDensity(value)}
        options={[
          { value: 'comfortable', label: 'Comfortable' },
          { value: 'compact', label: 'Compact' },
        ]}
      />
      <ToggleGroup
        label="Motion"
        value={motion}
        onValueChange={(value) => isMotionPreference(value) && setMotionPreference(value)}
        options={[
          { value: 'system', label: 'System' },
          { value: 'full', label: 'Full' },
          { value: 'reduced', label: 'Reduced' },
        ]}
      />
    </>
  );
}`;

export async function loadDocsSnippets(): Promise<DocsSnippets> {
  const [
    quickstart,
    layers,
    tailwindLayers,
    composition,
    formTableRecipes,
    routerLink,
    rtlExample,
    componentMapOverride,
    rulesOverride,
    eslint,
    eslintAgent,
    stylelint,
    baseline,
    codemodRun,
    codemodDiff,
    dtcg,
    motionTokens,
    motionJs,
    themeInit,
    themeStore,
    mcpConfig,
    claudeHooks,
    agents,
  ] = await Promise.all([
    highlight(QUICKSTART_SOURCE, 'bash'),
    highlight(appCssExample, 'css'),
    highlight(tailwindV4Example, 'css'),
    highlight(COMPOSITION_SOURCE, 'tsx'),
    highlight(FORM_TABLE_RECIPES_SOURCE, 'tsx'),
    highlight(ROUTER_LINK_SOURCE, 'tsx'),
    highlight(RTL_EXAMPLE_SOURCE, 'tsx'),
    highlight(COMPONENT_MAP_OVERRIDE_SOURCE, 'json'),
    highlight(RULES_OVERRIDE_SOURCE, 'json'),
    highlight(eslintExample, 'ts'),
    highlight(eslintAgentExample, 'ts'),
    highlight(stylelintExample, 'ts'),
    highlight(BASELINE_SOURCE, 'ts'),
    highlight(CODEMOD_RUN_SOURCE, 'bash'),
    highlight(CODEMOD_DIFF_SOURCE, 'tsx'),
    highlight(DTCG_SOURCE, 'json'),
    highlight(MOTION_TOKENS_SOURCE, 'json'),
    highlight(MOTION_JS_SOURCE, 'tsx'),
    highlight(THEME_INIT_SOURCE, 'tsx'),
    highlight(THEME_STORE_SOURCE, 'tsx'),
    highlight(mcpExample, 'json'),
    highlight(claudeHooksExample, 'json'),
    highlight(agentsExample, 'markdown'),
  ]);

  return {
    quickstart,
    layers,
    tailwindLayers,
    composition,
    formTableRecipes,
    routerLink,
    rtlExample,
    componentMapOverride,
    rulesOverride,
    eslint,
    eslintAgent,
    stylelint,
    baseline,
    codemodRun,
    codemodDiff,
    dtcg,
    motionTokens,
    motionJs,
    themeInit,
    themeStore,
    mcpConfig,
    claudeHooks,
    agents,
  };
}
