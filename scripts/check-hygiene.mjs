import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';
import {
  buildCountParityChecks,
  checkDocCountParity,
  findDocCountMismatches,
  lineNumberAt,
  stripFencedCodePreservingLines,
} from './lib/hygiene-counts.mjs';

export {
  buildCountParityChecks,
  findDocCountMismatches,
  lineNumberAt,
  stripFencedCodePreservingLines,
};

// Anchored to the repository, so running from another directory can never scan nothing and pass.
const ROOT = path.resolve(import.meta.dirname, '..');
const REQUIRE_DIST = Boolean(process.env.CI) || process.env.REQUIRE_DIST === '1';
const EM_EN_DASH_RE = /[\u2014\u2013]/;
const EM_DASH_ENTITY_RE = /&mdash;|&#0*8212;|&#x0*2014;/gi;
const EN_DASH_ENTITY_RE = /&ndash;|&#0*8211;|&#x0*2013;/gi;
// A spaced hyphen after a word or punctuation and before a word is a dash used as punctuation. A
// digit after the hyphen (subtraction, negative numbers) or nothing before it (list markers) is not.
const PROSE_SPACED_HYPHEN_RE = /(?<=[\p{L}.,;:!?)]) - (?=[\p{L}])/u;
// A home directory on Windows, macOS, or Linux, with either slash.
const LOCAL_PATH_RE = /[A-Za-z]:[\\/]Users[\\/]|\/(?:Users|home)\/[A-Za-z0-9._-]+\//;

const errors = [];

function report(file, message) {
  errors.push(`${file}: ${message}`);
}

/** Decodes named and numeric HTML dash entities so prose scans catch encoded em/en dashes. */
export function decodeDashEntities(text) {
  return text.replace(EM_DASH_ENTITY_RE, '\u2014').replace(EN_DASH_ENTITY_RE, '\u2013');
}

/** Returns hygiene issues found in a prose string (decoding HTML dash entities first). */
export function findProseIssues(text) {
  if (!text) return [];
  const decoded = decodeDashEntities(text);
  const issues = [];
  if (EM_EN_DASH_RE.test(decoded)) {
    issues.push('Contains em dash or en dash in prose.');
  }
  if (PROSE_SPACED_HYPHEN_RE.test(decoded)) {
    issues.push('Contains prose spaced hyphen.');
  }
  if (LOCAL_PATH_RE.test(text)) {
    issues.push('Contains local machine file path.');
  }
  return issues;
}

function checkProseText(label, text) {
  for (const issue of findProseIssues(text)) {
    report(label, issue);
  }
}

function walkFiles(dir, matcher, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === '.git' ||
      entry.name === '.astro' ||
      entry.name === 'playwright-report' ||
      entry.name === 'test-results'
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, matcher, out);
    } else if (matcher(full)) {
      out.push(full);
    }
  }
  return out;
}

function relative(file) {
  return path.relative(ROOT, file).replace(/\\/g, '/');
}

/** Strips backticked inline code spans from a comment before prose dash checks. */
export function commentProse(commentText) {
  return commentText.replace(/`[^`\n]+`/g, ' ');
}

/** Checks every comment in a JS or TS source; `lineOffset` maps an excerpt back to file lines. */
function checkComments(rel, src, lineOffset = 0) {
  let ast;
  try {
    ast = parse(src, {
      sourceType: 'module',
      plugins: ['typescript', 'jsx'],
      errorRecovery: true,
    });
  } catch {
    report(rel, 'Failed to parse source file for comment hygiene scan.');
    return;
  }
  for (const comment of ast.comments ?? []) {
    const text = comment.value.trim();
    const prose = commentProse(text);
    const line = (comment.loc?.start.line ?? 0) + lineOffset || '?';
    if (EM_EN_DASH_RE.test(prose) || PROSE_SPACED_HYPHEN_RE.test(prose)) {
      report(rel, `Disallowed dash in comment at line ${line}.`);
    }
    if (LOCAL_PATH_RE.test(text)) report(rel, `Local machine path in comment at line ${line}.`);
  }
}

function checkSourceComments() {
  const files = [
    ...walkFiles(path.join(ROOT, 'examples'), (f) => /\.(mjs|ts|tsx)$/.test(f)),
    ...walkFiles(
      path.join(ROOT, 'packages'),
      (f) => /\.(ts|tsx|mts)$/.test(f) && !f.includes(`${path.sep}dist${path.sep}`),
    ),
    ...walkFiles(path.join(ROOT, 'apps', 'web', 'src'), (f) => /\.(ts|tsx|mts)$/.test(f)),
    ...walkFiles(path.join(ROOT, 'scripts'), (f) => /\.(mjs|mts|ts)$/.test(f)),
  ];
  for (const file of files) {
    checkComments(relative(file), fs.readFileSync(file, 'utf8'));
  }
}

/**
 * Checks a document for local paths anywhere, and for dashes only in `prose`, the part a reader
 * sees as sentences rather than code.
 */
function checkDocument(rel, fullText, prose) {
  const decodedProse = decodeDashEntities(prose);
  if (LOCAL_PATH_RE.test(fullText)) report(rel, 'Contains local machine file path.');
  if (EM_EN_DASH_RE.test(decodedProse)) report(rel, 'Contains em dash or en dash in prose.');
  if (PROSE_SPACED_HYPHEN_RE.test(decodedProse)) report(rel, 'Contains prose spaced hyphen.');
}

export function markdownProse(markdown) {
  return markdown.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]+`/g, ' ');
}

/** README, DESIGN, AGENTS, the docs and examples folders, and every Astro page, layout, and component. */
function checkDocsAndTemplates() {
  const markdown = [
    path.join(ROOT, 'README.md'),
    path.join(ROOT, 'DESIGN.md'),
    path.join(ROOT, 'AGENTS.md'),
    ...walkFiles(path.join(ROOT, 'docs'), (f) => f.endsWith('.md')),
    ...walkFiles(path.join(ROOT, 'examples'), (f) => f.endsWith('.md')),
  ].filter((file) => fs.existsSync(file));
  for (const file of markdown) {
    const text = fs.readFileSync(file, 'utf8');
    checkDocument(relative(file), text, markdownProse(text));
  }

  for (const file of walkFiles(path.join(ROOT, 'apps', 'web', 'src'), (f) =>
    f.endsWith('.astro'),
  )) {
    const rel = relative(file);
    const text = fs.readFileSync(file, 'utf8');
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
    if (frontmatter) checkComments(rel, frontmatter[1] ?? '', 1);
    const template = frontmatter ? text.slice(frontmatter[0].length) : text;
    // Expressions in braces are code, not prose; their string literals reach the built HTML scan.
    const prose = stripTagsAndCode(template.replace(/<!--([\s\S]*?)-->/g, ' $1 ')).replace(
      /\{[^{}]*\}/g,
      ' ',
    );
    checkDocument(rel, template, prose);
  }
}

export function stripTagsAndCode(html) {
  const withoutCode = html
    .replace(/<(script|style|code|pre)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+data-verbatim[^>]*>[\s\S]*?<\/[^>]+>/gi, ' ');
  return withoutCode
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function checkBuiltHtmlAndMirrors() {
  const distDir = path.join(ROOT, 'apps', 'web', 'dist');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    if (REQUIRE_DIST) {
      report(
        'apps/web/dist',
        'index.html is missing. Run npm run build first (CI or REQUIRE_DIST=1).',
      );
    }
    return;
  }

  const htmlFiles = walkFiles(distDir, (f) => f.endsWith('.html'));
  const attrRegex = /\b(?:alt|aria-label|title|placeholder|content)="([^"]*)"/gi;
  const ldJsonRegex = /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;

  for (const file of htmlFiles) {
    const html = fs.readFileSync(file, 'utf8');
    const rel = relative(file);
    checkProseText(`${rel} (text)`, stripTagsAndCode(html));

    for (const match of html.matchAll(attrRegex)) {
      const val = match[1] ?? '';
      // Skip viewport/CSP/charset/URL meta content values.
      if (/^https?:\/\/|^width=|^text\/|^default-src|^index|^noindex/i.test(val)) continue;
      checkProseText(`${rel} (attr)`, val);
    }

    for (const match of html.matchAll(ldJsonRegex)) {
      try {
        const parsed = JSON.parse(match[1] ?? '{}');
        const walkJson = (node) => {
          if (typeof node === 'string') {
            if (!/^https?:\/\//i.test(node)) {
              checkProseText(`${rel} (json-ld)`, node);
            }
          } else if (Array.isArray(node)) {
            node.forEach(walkJson);
          } else if (node && typeof node === 'object') {
            Object.values(node).forEach(walkJson);
          }
        };
        walkJson(parsed);
      } catch {
        report(rel, 'Invalid JSON-LD block in built HTML.');
      }
    }
  }

  // Only the generated Markdown mirrors and llms.txt; third-party license texts under fonts/ are
  // verbatim legal text and stay out of the prose checks.
  const textMirrors = walkFiles(
    distDir,
    (f) => f.endsWith('.md') || path.basename(f) === 'llms.txt',
  );
  for (const file of textMirrors) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = relative(file);
    const withoutFences = content.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]+`/g, ' ');
    checkProseText(rel, withoutFences);
  }
}

function checkLockfileParity() {
  const lockPath = path.join(ROOT, 'package-lock.json');
  if (!fs.existsSync(lockPath)) return;
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  const packages = lock.packages ?? {};
  const keys = Object.keys(packages);

  for (const key of keys) {
    const meta = packages[key];
    if (meta && typeof meta.resolved === 'string' && meta.resolved.startsWith('file:')) {
      report('package-lock.json', `Disallowed file: dependency resolved for ${key}.`);
    }
    if (key.includes('win32-x64')) {
      const linuxCandidate = key.replace('win32-x64', 'linux-x64');
      const linuxGnuCandidate = key.replace('win32-x64-msvc', 'linux-x64-gnu');
      if (!packages[linuxCandidate] && !packages[linuxGnuCandidate]) {
        report(
          'package-lock.json',
          `Windows optional package ${key} has no matching linux-x64 entry.`,
        );
      }
    }
  }
}

/** Compares real paths so junctions, symlinks, and drive letter case never skip main() on Windows. */
function isEntryPoint() {
  if (!process.argv[1]) return false;
  const canonical = (file) => {
    let resolved;
    try {
      resolved = fs.realpathSync.native(file);
    } catch {
      resolved = path.resolve(file);
    }
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  };
  return canonical(path.resolve(process.argv[1])) === canonical(fileURLToPath(import.meta.url));
}

function main() {
  for (const required of [
    ['packages', 'ui', 'src'],
    ['apps', 'web', 'src'],
  ]) {
    if (!fs.existsSync(path.join(ROOT, ...required))) {
      console.error(`Hygiene check failed: ${required.join('/')} is missing under ${ROOT}.`);
      process.exit(1);
    }
  }

  checkSourceComments();
  checkDocsAndTemplates();
  checkBuiltHtmlAndMirrors();
  checkLockfileParity();
  checkDocCountParity({
    root: ROOT,
    requireDist: REQUIRE_DIST,
    walkFiles,
    relative,
    report,
  });

  if (errors.length > 0) {
    console.error('Hygiene check failed:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
  console.log('Hygiene check passed.');
}

if (isEntryPoint()) {
  main();
}
