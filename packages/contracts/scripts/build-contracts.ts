import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { SITE_CONFIG } from '../../../site.config';
import { COMPONENT_CONTRACTS } from '../src/data/components.js';
import { EXCLUDED_PRIMITIVES } from '../src/data/excluded-primitives.js';
import { COMPONENT_IDS } from '../src/literals/index.js';
import {
  BoundGuardConfigSchema,
  ContractsManifestSchema,
  TokenManifestSchema,
} from '../src/schemas/index.js';
import { renderContractMarkdown, renderLlmsTxt } from './render-markdown.js';

const repoDir = path.resolve(import.meta.dirname, '..', '..', '..');
const distDir = path.resolve(import.meta.dirname, '..', 'dist');
const markdownDir = path.join(distDir, 'markdown');

/** Honors SOURCE_DATE_EPOCH (reproducible-builds.org) so identical sources emit identical files. */
function buildTimestamp(): string {
  const epoch = process.env.SOURCE_DATE_EPOCH;
  if (epoch === undefined || epoch === '') return new Date().toISOString();
  if (!/^\d+$/.test(epoch)) {
    throw new Error(`SOURCE_DATE_EPOCH must be whole seconds since 1970, got "${epoch}".`);
  }
  return new Date(Number(epoch) * 1000).toISOString();
}

function readBaseUiVersion(): string {
  const uiPkgPath = path.join(repoDir, 'packages', 'ui', 'package.json');
  const uiPkg = JSON.parse(fs.readFileSync(uiPkgPath, 'utf8')) as {
    dependencies?: Record<string, unknown>;
  };
  const version = uiPkg.dependencies?.['@base-ui/react'];
  if (typeof version !== 'string' || version.length === 0) {
    throw new Error(`Expected @base-ui/react dependency version in ${uiPkgPath}.`);
  }
  return version;
}

function readRepoLicense(): string {
  const rootPkgPath = path.join(repoDir, 'package.json');
  const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8')) as {
    license?: unknown;
  };
  return typeof rootPkg.license === 'string' && rootPkg.license.length > 0
    ? rootPkg.license
    : 'MIT';
}

const manifest = ContractsManifestSchema.parse({
  schemaVersion: 1,
  generatedAt: buildTimestamp(),
  baseUiVersion: readBaseUiVersion(),
  components: COMPONENT_CONTRACTS,
  excludedPrimitives: EXCLUDED_PRIMITIVES,
});

// The schema checks each contract's shape; coverage and order are checked against COMPONENT_IDS.
const ids = manifest.components.map((c) => c.id);
if (ids.join() !== COMPONENT_IDS.join()) {
  const missing = COMPONENT_IDS.filter((id) => !ids.includes(id));
  throw new Error(
    `Contracts must list every COMPONENT_IDS entry once, in order. Missing: ${missing.join(', ') || 'none'}.`,
  );
}

// Fail fast if the token build drifted from the schema every downstream consumer parses.
const tokenManifestPath = fileURLToPath(import.meta.resolve('@boundui/tokens/manifest'));
const tokenManifest = TokenManifestSchema.parse(
  JSON.parse(fs.readFileSync(tokenManifestPath, 'utf8')),
);

// Mirrors and llms.txt link to the deployed site, so a fork only edits its origin in one place.
const origin = SITE_CONFIG.origin.replace(/\/+$/, '');

// Editors validate bound-guard.config.json against this through its "$schema" key; "input" mode
// describes what a config author writes, which is what the file on disk must satisfy.
const guardJsonSchema = z.toJSONSchema(BoundGuardConfigSchema, {
  target: 'draft-2020-12',
  io: 'input',
  override: ({ jsonSchema }) => {
    // Zod 4 tags startsWith and endsWith checks with a nonstandard "format" that strict validators
    // such as Ajv reject as unknown; the emitted "pattern" entries already encode both checks.
    if (jsonSchema.format === 'starts_with' || jsonSchema.format === 'ends_with') {
      delete jsonSchema.format;
    }
  },
});

fs.rmSync(markdownDir, { recursive: true, force: true });
fs.mkdirSync(markdownDir, { recursive: true });
const writeJson = (file: string, data: unknown) =>
  fs.writeFileSync(path.join(distDir, file), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
writeJson('contracts.json', manifest);
writeJson('bound-guard.schema.json', guardJsonSchema);
for (const contract of manifest.components) {
  fs.writeFileSync(
    path.join(markdownDir, `${contract.id}.md`),
    renderContractMarkdown(contract, origin),
    'utf8',
  );
}
fs.writeFileSync(
  path.join(distDir, 'llms.txt'),
  renderLlmsTxt(manifest, tokenManifest, {
    origin,
    repoUrl: SITE_CONFIG.repoUrl,
    license: readRepoLicense(),
  }),
  'utf8',
);

console.log(
  `Built @boundui/contracts: ${manifest.components.length} contracts, ${manifest.components.length} Markdown mirrors, llms.txt, bound-guard.schema.json.`,
);
