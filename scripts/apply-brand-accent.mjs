import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { BRAND_ACCENT_TOKEN_SPECS, BRAND_THEME_FILES } from '@boundui/tokens/brand-accent';

// Patches ONLY the 12 brand-accent token color values inside the 4 protected semantic theme files
// from a brand-accent.json bundle exported by the OKLCH Brand Accent Playground.
// Existing $description, $type, $extensions, and Prettier formatting stay intact.

const USAGE =
  'Usage: node scripts/apply-brand-accent.mjs <path-to-brand-accent.json> [--dry-run] [--protected-dir <dir>]';
const ROOT = path.resolve(import.meta.dirname, '..');
const DEFAULT_PROTECTED_DIR = path.join(ROOT, 'packages', 'tokens', 'src', 'protected');

/** Strict allowlist of protected theme files; rejects path traversal and unexpected targets. */
const ALLOWED_FILES = new Map(
  Object.values(BRAND_THEME_FILES).map((filename) => [filename, filename]),
);

/** Exact 12 brand-hued semantic token leaf paths allowed to be patched. */
const BRAND_TOKEN_PATHS = BRAND_ACCENT_TOKEN_SPECS.map((spec) => spec.path);

function fail(message, showUsage = false) {
  console.error(`apply-brand-accent failed: ${message}`);
  if (showUsage) console.error(USAGE);
  process.exit(1);
}

function isPlainRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getOwnPath(root, segments) {
  let current = root;
  for (const segment of segments) {
    if (!isPlainRecord(current) || !Object.hasOwn(current, segment)) return undefined;
    current = current[segment];
  }
  return current;
}

function validateOklchComponents(node, label) {
  if (!isPlainRecord(node) || !isPlainRecord(node.$value)) {
    fail(`${label} is missing an object $value.`);
  }
  const { colorSpace, components } = node.$value;
  if (colorSpace !== 'oklch') {
    fail(`${label} has colorSpace "${String(colorSpace)}"; expected "oklch".`);
  }
  if (!Array.isArray(components) || components.length !== 3) {
    fail(`${label} must provide exactly 3 OKLCH components [l, c, h].`);
  }
  const [l, c, h] = components;
  if (
    typeof l !== 'number' ||
    typeof c !== 'number' ||
    typeof h !== 'number' ||
    !Number.isFinite(l) ||
    !Number.isFinite(c) ||
    !Number.isFinite(h)
  ) {
    fail(`${label} contains non-numeric OKLCH components.`);
  }
  if (l < 0 || l > 1 || c < 0 || c > 0.5 || h < 0 || h > 360) {
    fail(`${label} components [${l}, ${c}, ${h}] are outside valid OKLCH bounds.`);
  }
  return [l, c, h];
}

/** Matches Prettier formatting for packages/tokens/src/protected/semantic.*.tokens.json. */
function formatSemanticJson(data) {
  return `${JSON.stringify(data, null, 2).replace(
    /\[\n\s+(-?\d+(?:\.\d+)?),\n\s+(-?\d+(?:\.\d+)?),\n\s+(-?\d+(?:\.\d+)?)\n\s+\]/g,
    '[$1, $2, $3]',
  )}\n`;
}

function parseCliArgs(argv) {
  let bundleArg = null;
  let dryRun = false;
  let protectedDir = DEFAULT_PROTECTED_DIR;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    }
    if (arg === '--dry-run') {
      dryRun = true;
      continue;
    }
    if (arg === '--protected-dir') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        fail('missing directory value for --protected-dir.', true);
      }
      protectedDir = path.resolve(next);
      i += 1;
      continue;
    }
    if (arg.startsWith('--protected-dir=')) {
      const value = arg.slice('--protected-dir='.length);
      if (!value) {
        fail('missing directory value for --protected-dir.', true);
      }
      protectedDir = path.resolve(value);
      continue;
    }
    if (arg.startsWith('-')) {
      fail(`unknown option "${arg}".`, true);
    }
    if (bundleArg !== null) {
      fail(`unexpected extra argument "${arg}".`, true);
    }
    bundleArg = arg;
  }
  if (!bundleArg) {
    fail('missing path to brand-accent.json.', true);
  }
  return { bundlePath: path.resolve(bundleArg), dryRun, protectedDir };
}

function main() {
  const { bundlePath, dryRun, protectedDir } = parseCliArgs(process.argv.slice(2));
  if (!fs.existsSync(bundlePath)) {
    fail(`file not found: ${bundlePath}`);
  }

  let bundle;
  try {
    bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8'));
  } catch (error) {
    fail(
      `could not parse JSON in ${bundlePath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (!isPlainRecord(bundle) || !isPlainRecord(bundle.files)) {
    fail('bundle must be a JSON object containing a "files" map.');
  }

  const fileKeys = Object.keys(bundle.files);
  for (const key of fileKeys) {
    if (!ALLOWED_FILES.has(key)) {
      fail(
        `disallowed target file "${key}". Only the 4 protected semantic.*.tokens.json files may be patched.`,
      );
    }
  }
  for (const requiredKey of ALLOWED_FILES.keys()) {
    if (!Object.hasOwn(bundle.files, requiredKey)) {
      fail(`bundle is missing required theme file "${requiredKey}".`);
    }
  }

  // Validate and prepare every target file in memory before writing anything to disk.
  const plannedWrites = [];
  for (const [bundleKey, safeFilename] of ALLOWED_FILES.entries()) {
    const targetPath = path.join(protectedDir, safeFilename);
    if (path.dirname(targetPath) !== protectedDir) {
      fail(`refusing to write outside ${protectedDir}: ${targetPath}`);
    }
    if (!fs.existsSync(targetPath)) {
      fail(`expected protected token file is missing: ${targetPath}`);
    }

    const exportedTree = bundle.files[bundleKey];
    if (!isPlainRecord(exportedTree)) {
      fail(`files["${bundleKey}"] must be an object.`);
    }

    let semanticData;
    try {
      semanticData = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
    } catch (error) {
      fail(
        `could not parse ${safeFilename}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    let patchedCount = 0;
    for (const segments of BRAND_TOKEN_PATHS) {
      const tokenPath = segments.join('.');
      const exportedNode = getOwnPath(exportedTree, segments);
      if (!exportedNode) {
        fail(`${bundleKey} is missing required token "${tokenPath}".`);
      }
      const nextComponents = validateOklchComponents(exportedNode, `${bundleKey}:${tokenPath}`);

      const targetNode = getOwnPath(semanticData, segments);
      if (!isPlainRecord(targetNode)) {
        fail(`target ${safeFilename} is missing token node "${tokenPath}".`);
      }

      if (
        isPlainRecord(targetNode.$value) &&
        targetNode.$value.colorSpace === 'oklch' &&
        Array.isArray(targetNode.$value.components)
      ) {
        targetNode.$value.components = nextComponents;
      } else if (typeof targetNode.$value === 'string') {
        // Light mode selection.fg starts as a "{neutral.900}" alias; replace only $value while
        // keeping $type, $description, and $extensions untouched.
        targetNode.$value = {
          colorSpace: 'oklch',
          components: nextComponents,
          alpha: 1,
        };
      } else {
        fail(`target ${safeFilename}:${tokenPath} has an unsupported $value shape.`);
      }
      patchedCount += 1;
    }

    plannedWrites.push({
      safeFilename,
      targetPath,
      patchedCount,
      content: formatSemanticJson(semanticData),
    });
  }

  for (const write of plannedWrites) {
    const rel = path.relative(ROOT, write.targetPath).replace(/\\/g, '/');
    if (dryRun) {
      console.log(`[dry-run] Would patch ${write.patchedCount} tokens in ${rel}`);
    } else {
      fs.writeFileSync(write.targetPath, write.content, 'utf8');
      console.log(`Patched ${write.patchedCount} tokens in ${rel}`);
    }
  }

  console.log('');
  console.log('Next steps (protected token files require explicit governance approval):');
  console.log('  Unix / macOS / Git Bash:');
  console.log(
    '    ALLOW_PROTECTED_TOKEN_EDIT=1 npm run build:packages && ALLOW_PROTECTED_TOKEN_EDIT=1 npm run check:protected',
  );
  console.log('  PowerShell:');
  console.log(
    "    $env:ALLOW_PROTECTED_TOKEN_EDIT = '1'; npm run build:packages; npm run check:protected",
  );
  console.log('  Pull request CI: add the "approved-token-change" label.');
}

main();
