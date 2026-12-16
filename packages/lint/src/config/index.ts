import fs from 'node:fs';
import path from 'node:path';
import {
  GOVERNED_UI_PACKAGE,
  type LintRuleId,
  type LintRuleLevel,
} from '@boundui/contracts/literals';
import { COMPONENT_CONTRACTS } from '@boundui/contracts';
import {
  BoundGuardConfigSchema,
  TokenManifestSchema,
  type BoundGuardConfig,
  type ComponentReplacement,
  type LocalComponentContract,
} from '@boundui/contracts/schemas';
import {
  DEFAULT_COMPONENT_MAP,
  LABELED_COMPONENTS,
  resolveComponentMap,
  type BoundLintRuleOptions,
  type ComponentMapOverride,
} from '../core/index.js';
import {
  componentMapOverridesFromContracts,
  isAllowlistedManifestSpecifier,
  loadLocalComponentContracts,
  resolveConfinedPath,
  resolveManifestPath,
  resolveWorkspaceRoot,
  type ResolvedManifestLocation,
} from './resolve-manifest.js';

export {
  componentMapOverridesFromContracts,
  isAllowlistedManifestSpecifier,
  loadLocalComponentContracts,
  resolveConfinedPath,
  resolveManifestPath,
  resolveWorkspaceRoot,
  type ResolvedManifestLocation,
};

export const BOUND_GUARD_CONFIG_FILE = 'bound-guard.config.json';

const GOVERNED_UI_IMPORT_PATH = GOVERNED_UI_PACKAGE;

/** Known `@boundui/ui` component display names from `@boundui/contracts`. */
const KNOWN_BOUND_UI_COMPONENTS: ReadonlySet<string> = new Set(
  COMPONENT_CONTRACTS.filter((contract) => contract.importPath === GOVERNED_UI_IMPORT_PATH).map(
    (contract) => contract.displayName,
  ),
);

export { LABELED_COMPONENTS };

/** Returns a fresh copy of the contract-derived HTML tag to governed component map. */
export function deriveDefaultComponentMap(): Record<string, ComponentReplacement> {
  return { ...DEFAULT_COMPONENT_MAP };
}

export interface LoadBoundGuardConfigOptions {
  /** Config path relative to `rootDir` (or absolute); defaults to `bound-guard.config.json`. */
  readonly configFile?: string | undefined;
  /**
   * Controls whether resolved token values stay on the loaded manifest. By default,
   * color, spacing, radius, text-scale, font-weight, and motion duration tokens keep
   * their values so auto-fixes honor retuned forks and perceptual color thresholds;
   * pass `true` to keep values for every token or `false` to strip all values for a
   * names-only manifest.
   */
  readonly includeValues?: boolean | undefined;
}

export interface LoadedBoundGuardConfig {
  readonly config: BoundGuardConfig;
  /** Consumer-authored local component contracts discovered from `localContractsDir` / `localComponentsDir`. */
  readonly localContracts: readonly LocalComponentContract[];
  /** Glob targeting `localComponentsDir` where `@base-ui/react` imports are allowed under Bound lint rules. */
  readonly localComponentsGlobs: readonly string[];
  /** Optional per-rule enforcement overrides from `bound-guard.config.json`. */
  readonly rules?: Partial<Record<LintRuleId, LintRuleLevel>> | undefined;
  /** Options for the ESLint plugin, as rule options or `settings.bound`. */
  readonly eslintOptions: BoundLintRuleOptions;
  /** Options for the Stylelint plugin; CSS has no raw controls, so no component map. */
  readonly stylelintOptions: BoundLintRuleOptions;
}

/**
 * Reads and validates `bound-guard.config.json` and the token manifest it points at,
 * returning plugin options for ESLint and Stylelint. A missing manifest is an error
 * rather than an empty registry: an empty registry reports every `var(--bound-*)` as
 * unknown and lets real drift hide in that noise.
 */
export function loadBoundGuardConfig(
  rootDir: string,
  options: LoadBoundGuardConfigOptions = {},
): LoadedBoundGuardConfig {
  const root = path.resolve(rootDir);
  const configPath = path.resolve(root, options.configFile ?? BOUND_GUARD_CONFIG_FILE);
  const configLabel = displayPath(root, configPath);
  const config = validate(
    BoundGuardConfigSchema,
    readJson(configPath, configLabel, `Bound guard config not found at ${configLabel}.`),
    configLabel,
  );
  validateComponentMap(config.componentMap, configLabel);

  const manifestLocation = resolveManifestPath(root, config.tokensManifest);
  const manifest = validate(
    TokenManifestSchema,
    readJson(
      manifestLocation.absolutePath,
      manifestLocation.label,
      `Token manifest not found at ${manifestLocation.label}. Run npm run build:packages first.`,
    ),
    manifestLocation.label,
  );

  if (config.tokenPrefix !== manifest.prefix) {
    throw new Error(
      `Token prefix mismatch: ${configLabel} sets "${config.tokenPrefix}" but ${manifestLocation.label} built "${manifest.prefix}".`,
    );
  }

  const localContracts = loadLocalComponentContracts(root, config);
  const localOverrides = componentMapOverridesFromContracts(localContracts);
  const normalizedLocalDir = config.localComponentsDir
    ?.replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/\/+$/, '');
  if (normalizedLocalDir !== undefined) {
    validateLocalComponentsDirScope(normalizedLocalDir, config.governedAppGlobs, configLabel);
  }
  const localComponentsGlobs = normalizedLocalDir
    ? [`${normalizedLocalDir}/**/*.{ts,tsx,js,jsx,mts,cts,mjs}`]
    : [];

  // Build timestamps and contrast data are dropped so options stay stable across rebuilds.
  // Color, spacing/radius/text scale, weight, and duration tokens keep values by default so
  // autofixes honor retuned forks and perceptual color caps; motion tokens always keep category
  // and reduced/none metadata so private channel guards and reduced-motion checks stay exact.
  const tokensManifest = {
    prefix: manifest.prefix,
    tokens: manifest.tokens.map((token) => {
      const keepValues =
        options.includeValues === true ||
        (options.includeValues !== false && needsValuesByDefault(token, manifest.prefix));
      const motionMeta =
        token.category === 'motion'
          ? {
              category: token.category,
              ...(token.motion === undefined
                ? {}
                : {
                    motion: {
                      reducedValue: token.motion.reducedValue,
                      noneValue: token.motion.noneValue,
                    },
                  }),
            }
          : {};
      return keepValues
        ? { name: token.name, tier: token.tier, ...motionMeta, values: token.values }
        : { name: token.name, tier: token.tier, ...motionMeta };
    }),
  };
  const resolvedComponentMap = resolveComponentMap({
    ...localOverrides,
    ...config.componentMap,
  });
  const ruleLevels = config.rules;
  const sharedRuleExtras = {
    ...(config.enforceTailwindPaletteBan === undefined
      ? {}
      : { enforceTailwindPaletteBan: config.enforceTailwindPaletteBan }),
    ...(config.fixScales === undefined ? {} : { fixScales: config.fixScales }),
    ...(ruleLevels === undefined ? {} : { ruleLevels }),
  };
  return {
    config,
    localContracts,
    localComponentsGlobs,
    ...(ruleLevels === undefined ? {} : { rules: ruleLevels }),
    eslintOptions: {
      tokensManifest,
      tokenPrefix: config.tokenPrefix,
      componentMap: resolvedComponentMap,
      protectedTokenGlobs: config.protectedTokenGlobs,
      ...sharedRuleExtras,
      rootDir: root,
    },
    stylelintOptions: {
      tokensManifest,
      tokenPrefix: config.tokenPrefix,
      protectedTokenGlobs: config.protectedTokenGlobs,
      ...sharedRuleExtras,
      rootDir: root,
    },
  };
}

/** Tokens whose resolved values drive safe color, length, weight, and duration autofixes. */
function needsValuesByDefault(
  token: { readonly name: string; readonly dtcgType: string },
  prefix: string,
): boolean {
  return (
    token.dtcgType === 'color' ||
    token.name.startsWith(`${prefix}space-`) ||
    token.name.startsWith(`${prefix}radius-`) ||
    token.name.startsWith(`${prefix}text-`) ||
    token.name.startsWith(`${prefix}weight-`) ||
    token.name.startsWith(`${prefix}duration-`)
  );
}

/** Rejects overly broad `localComponentsDir` values that would waive Base UI import checks across the whole app. */
function validateLocalComponentsDirScope(
  normalizedLocalDir: string,
  governedAppGlobs: readonly string[],
  configLabel: string,
): void {
  if (
    normalizedLocalDir.length === 0 ||
    normalizedLocalDir === '.' ||
    normalizedLocalDir === '..'
  ) {
    throw new Error(
      `Invalid ${configLabel}: localComponentsDir "${normalizedLocalDir}" cannot target the workspace root.`,
    );
  }
  const appRoots = governedAppGlobs
    .map(
      (glob) =>
        glob.replace(/\\/g, '/').replace(/^\.\//, '').split('*')[0]?.replace(/\/+$/, '') ?? '',
    )
    .filter((prefix) => prefix.length > 0);
  if (
    appRoots.length > 0 &&
    appRoots.every(
      (appRoot) => appRoot === normalizedLocalDir || appRoot.startsWith(`${normalizedLocalDir}/`),
    )
  ) {
    throw new Error(
      `Invalid ${configLabel}: localComponentsDir "${normalizedLocalDir}" covers every governedAppGlobs root (${appRoots.join(', ')}). Scope localComponentsDir to a dedicated subfolder such as "src/components/governed".`,
    );
  }
}

/** Rejects `@boundui/ui` targets in `componentMap` that do not match a contract `displayName`. */
function validateComponentMap(
  componentMap: Readonly<Record<string, ComponentMapOverride>>,
  configLabel: string,
): void {
  for (const [tag, replacement] of Object.entries(componentMap)) {
    if (replacement === false) continue;
    if (
      replacement.importPath === GOVERNED_UI_IMPORT_PATH &&
      !KNOWN_BOUND_UI_COMPONENTS.has(replacement.component)
    ) {
      throw new Error(
        `Invalid ${configLabel}: componentMap.${tag} targets unknown ${GOVERNED_UI_IMPORT_PATH} component "${replacement.component}".`,
      );
    }
  }
}

/** Repo relative POSIX path for messages, or the absolute path when outside the root. */
function displayPath(root: string, target: string): string {
  const relative = path.relative(root, target);
  const outside =
    relative === '' ||
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative);
  return (outside ? target : relative).replace(/\\/g, '/');
}

function readJson(absolutePath: string, label: string, missingMessage: string): unknown {
  let text: string;
  try {
    text = fs.readFileSync(absolutePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(missingMessage, { cause: error });
    }
    throw error;
  }
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`${label} is not valid JSON.`, { cause: error });
  }
}

/** The slice of a zod schema used here, so this package needs no direct zod dependency. */
interface Schema<T> {
  safeParse(data: unknown):
    | { readonly success: true; readonly data: T }
    | {
        readonly success: false;
        readonly error: {
          readonly issues: readonly { readonly path: readonly PropertyKey[]; message: string }[];
        };
      };
}

/** Lists at most a few issues; a stale manifest can fail on every one of its tokens. */
function validate<T>(schema: Schema<T>, data: unknown, label: string): T {
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  const { issues } = parsed.error;
  const shown = issues
    .slice(0, 3)
    .map((issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`);
  const more = issues.length > shown.length ? `; and ${issues.length - shown.length} more` : '';
  throw new Error(`Invalid ${label}: ${shown.join('; ')}${more}.`);
}
