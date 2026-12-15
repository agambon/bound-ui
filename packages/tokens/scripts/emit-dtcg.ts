import { ALL_TOKEN_NAMES, type ThemeMode } from '../src/index.js';

export type JsonObject = Record<string, unknown>;

export const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export interface BuildDtcgInput {
  readonly modesExtension: string;
  readonly baseFiles: readonly string[];
  readonly themeModeFiles: Readonly<Record<Exclude<ThemeMode, 'light'>, string>>;
  readonly readSourceFile: (relFile: string) => JsonObject;
}

const TOKEN_NAMES = new Set<string>(ALL_TOKEN_NAMES);
const sorted = (names: readonly string[]): string => [...names].sort().join();

function mergeGroups(target: JsonObject, source: JsonObject, at: readonly string[]): void {
  for (const [key, value] of Object.entries(source)) {
    const existing = target[key];
    if (existing === undefined) {
      target[key] = value;
    } else if (
      isObject(existing) &&
      isObject(value) &&
      !('$value' in existing) &&
      !('$value' in value)
    ) {
      mergeGroups(existing, value, [...at, key]);
    } else {
      throw new Error(`DTCG export collision at ${[...at, key].join('.')}.`);
    }
  }
}

function attachMode(
  base: JsonObject,
  modeTree: JsonObject,
  mode: ThemeMode,
  modesExtension: string,
  at: readonly string[],
): void {
  for (const [key, node] of Object.entries(modeTree)) {
    const target = base[key];
    if (!isObject(node) || !isObject(target)) continue;
    if ('$value' in node) {
      const extensions = isObject(target.$extensions) ? target.$extensions : {};
      const modes = isObject(extensions[modesExtension]) ? extensions[modesExtension] : {};
      modes[mode] = node.$value;
      extensions[modesExtension] = modes;
      target.$extensions = extensions;
    } else {
      attachMode(target, node, mode, modesExtension, [...at, key]);
    }
  }
}

function collectDtcgTokenNames(
  tree: JsonObject,
  at: readonly string[] = [],
  out: string[] = [],
): string[] {
  for (const [key, node] of Object.entries(tree)) {
    if (key.startsWith('$') || !isObject(node)) continue;
    if ('$value' in node) out.push(`--bound-${[...at, key].join('-')}`);
    else collectDtcgTokenNames(node, [...at, key], out);
  }
  return out;
}

/**
 * Merges light, comfortable, and full-motion DTCG sources with alternate theme modes carried in
 * `$extensions["bound.modes"]` so every alias still resolves in the unified export.
 */
export function buildDtcgExport(input: BuildDtcgInput): JsonObject {
  const { modesExtension, baseFiles, themeModeFiles, readSourceFile } = input;
  const dtcg: JsonObject = {
    $description:
      'Bound UI design system tokens. Base values are the light theme at comfortable density and full motion; ' +
      `$extensions["${modesExtension}"] carries dark, light-contrast, dark-contrast, compact, reduced, and none values.`,
  };

  for (const file of baseFiles) {
    mergeGroups(dtcg, readSourceFile(file), []);
  }
  attachMode(dtcg, readSourceFile(themeModeFiles.dark), 'dark', modesExtension, []);
  attachMode(
    dtcg,
    readSourceFile(themeModeFiles['light-contrast']),
    'light-contrast',
    modesExtension,
    [],
  );
  attachMode(
    dtcg,
    readSourceFile(themeModeFiles['dark-contrast']),
    'dark-contrast',
    modesExtension,
    [],
  );

  const dtcgTokenNames = collectDtcgTokenNames(dtcg);
  if (sorted(dtcgTokenNames) !== sorted(ALL_TOKEN_NAMES)) {
    const missing = ALL_TOKEN_NAMES.filter((name) => !dtcgTokenNames.includes(name));
    const extra = dtcgTokenNames.filter((name) => !TOKEN_NAMES.has(name));
    throw new Error(
      `DTCG export token coverage mismatch. Missing: ${missing.join(', ') || 'none'}. Extra: ${extra.join(', ') || 'none'}.`,
    );
  }

  return dtcg;
}
