import fs from 'node:fs';
import path from 'node:path';
import { LINT_RULE_IDS, STYLELINT_RULE_IDS } from '@boundui/contracts/literals';

// Anchored right before every captured count so neither multi-digit tail slices ("up to 50" -> "0")
// nor version numbers ("Base UI 1.9.0 components", "React 19 components") can ever bypass the guard.
const NUM_GUARD = String.raw`(?<!\bup to\s+\`?)(?<!\bof the\s+\`?)(?<!\b(?:React|Astro|Vite|ESLint|Stylelint|Node|UI)\s+\`?)(?<![\w.])`;

export function stripFencedCodePreservingLines(markdown) {
  return markdown.replace(/```[\s\S]*?```/g, (block) => block.replace(/[^\n]/g, ''));
}

export function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/** Builds the documentation count parity matchers from manifest and dist totals. */
export function buildCountParityChecks(counts) {
  const checks = [
    {
      label: 'tokens',
      expected: counts.tokenCount,
      patterns: [
        new RegExp(`${NUM_GUARD}(\\d+)-token\\b`, 'g'),
        new RegExp(
          `${NUM_GUARD}(\\d+)\`?\\s+(?:design\\s+|(?:DTCG\\s+)?OKLCH(?:\\s+and\\s+motion)?\\s+)?tokens\\b`,
          'g',
        ),
      ],
    },
    {
      label: 'protected tokens',
      expected: counts.protectedCount,
      patterns: [
        new RegExp(`${NUM_GUARD}(\\d+)\`?\\s+protected(?!\\s+motion\\b)(?:\\s+tokens?)?\\b`, 'g'),
        /\bProtected tokens\s*\(\s*`?(?<![\w.])(\d+)`?\s*\)/g,
      ],
    },
    {
      label: 'scoped tokens',
      expected: counts.scopedCount,
      patterns: [
        new RegExp(`${NUM_GUARD}(\\d+)\`?\\s+scoped(?:\\s+tokens?)?\\b`, 'g'),
        /\bScoped tokens\s*\(\s*`?(?<![\w.])(\d+)`?(?:\s+total)?\s*[:)]/g,
      ],
    },
    {
      label: 'contrast pairs',
      expected: counts.pairCount,
      patterns: [
        new RegExp(
          `${NUM_GUARD}(\\d+)\`?\\s+(?:(?:verified\\s+)?contrast|foreground\\s+and\\s+background)\\s+pairs\\b`,
          'g',
        ),
        /\b(?:(?:verified\s+)?contrast|foreground\s+and\s+background)\s+pairs\b[^\n]*\bAll\s+`?(?<![\w.])(\d+)`?\s+pass\b/g,
      ],
    },
    {
      label: 'governed components',
      expected: counts.componentCount,
      patterns: [
        new RegExp(
          `${NUM_GUARD}(\\d+)\`?\\s+(?:governed\\s+|locked(?:\\s+React)?\\s+)?components\\b`,
          'g',
        ),
        new RegExp(`${NUM_GUARD}(\\d+)\`?\\s+interactive\\s+component\\s+pages\\b`, 'g'),
        /\bper component\s*\(\s*`?(?<![\w.])(\d+)`?\s*\)/g,
      ],
    },
    {
      label: 'excluded Base UI primitives',
      expected: counts.excludedCount,
      patterns: [
        new RegExp(
          `${NUM_GUARD}(\\d+)\`?\\s+(?:intentionally\\s+)?excluded\\s+(?:Base UI\\s+)?primitives\\b`,
          'g',
        ),
        new RegExp(
          `${NUM_GUARD}(\\d+)\`?\\s+documented\\s+(?:\`?EXCLUDED_PRIMITIVES\`?|exclusions\\s+in\\s+\`?EXCLUDED_PRIMITIVES\`?)\\b`,
          'g',
        ),
      ],
    },
    {
      label: 'lint rules',
      expected: counts.lintRuleCount,
      patterns: [
        new RegExp(
          `${NUM_GUARD}(\\d+)\`?\\s+(?:lint|ESLint|\`bound\\/\\*\`(?:\\s+lint)?)\\s+rules\\b`,
          'g',
        ),
        /\ball\s+`?(?<![\w.])(\d+)`?\s+rules\b/gi,
        new RegExp(
          `${NUM_GUARD}(\\d+)-rule\\s+(?:(?:browser-safe\\s+)?core|lint\\s+engine)\\b`,
          'g',
        ),
      ],
    },
    {
      label: 'CSS rules',
      expected: counts.stylelintRuleCount,
      patterns: [new RegExp(`${NUM_GUARD}(\\d+)\`?\\s+(?:CSS|Stylelint)\\s+rules\\b`, 'g')],
    },
  ];

  if (counts.motionTokenCount !== null && counts.motionTokenCount !== undefined) {
    checks.push({
      label: 'motion tokens',
      expected: counts.motionTokenCount,
      patterns: [
        new RegExp(
          `${NUM_GUARD}(\\d+)\`?\\s+(?:(?:protected|locked)\\s+)?motion\\s+tokens\\b`,
          'g',
        ),
      ],
    });
  }

  if (counts.motionProofCount !== null && counts.motionProofCount !== undefined) {
    checks.push({
      label: 'motion proofs',
      expected: counts.motionProofCount,
      patterns: [
        new RegExp(
          `${NUM_GUARD}(\\d+)\`?\\s+(?:(?:verified|build-time)\\s+)?motion\\s+proofs\\b`,
          'g',
        ),
      ],
    });
  }

  if (counts.pageCount !== null && counts.pageCount !== undefined) {
    checks.push({
      label: 'static pages',
      expected: counts.pageCount,
      patterns: [new RegExp(`${NUM_GUARD}(\\d+)\`?\\s+(?:static\\s+)?pages\\b`, 'g')],
    });
  }

  return checks;
}

/** Scans Markdown prose (excluding fenced code blocks) for stale inventory counts. */
export function findDocCountMismatches(rawMarkdown, counts) {
  const mismatches = [];
  // Remove bold markers without altering line breaks so reported line numbers stay exact.
  const scanText = stripFencedCodePreservingLines(rawMarkdown).replace(/\*\*/g, '');
  for (const check of buildCountParityChecks(counts)) {
    for (const pattern of check.patterns) {
      pattern.lastIndex = 0;
      for (const match of scanText.matchAll(pattern)) {
        const cited = Number(match[1]);
        if (cited !== check.expected) {
          mismatches.push({
            line: lineNumberAt(scanText, match.index ?? 0),
            cited,
            expected: check.expected,
            label: check.label,
          });
        }
      }
    }
  }
  return mismatches;
}

/**
 * Verifies explicit inventory counts cited in top-level docs against the built manifests,
 * canonical rule lists, and built static site pages so docs never silently drift.
 */
export function checkDocCountParity({ root, requireDist, walkFiles, relative, report }) {
  const tokensPath = path.join(root, 'packages', 'tokens', 'dist', 'tokens.manifest.json');
  const contractsPath = path.join(root, 'packages', 'contracts', 'dist', 'contracts.json');
  const distDir = path.join(root, 'apps', 'web', 'dist');

  const missing = [tokensPath, contractsPath].filter((p) => !fs.existsSync(p));
  if (missing.length > 0) {
    if (requireDist) {
      for (const file of missing) {
        report(
          relative(file),
          'Built manifest is missing for doc count parity. Run npm run build:packages first (CI or REQUIRE_DIST=1).',
        );
      }
    } else {
      console.log('Note: doc count parity skipped (built manifests missing).');
    }
    return;
  }

  const tokensManifest = JSON.parse(fs.readFileSync(tokensPath, 'utf8'));
  const contractsManifest = JSON.parse(fs.readFileSync(contractsPath, 'utf8'));

  const tokens = Array.isArray(tokensManifest.tokens) ? tokensManifest.tokens : [];
  const pageCount = fs.existsSync(path.join(distDir, 'index.html'))
    ? walkFiles(
        distDir,
        (f) => f.endsWith('.html') && !fs.readFileSync(f, 'utf8').includes('http-equiv="refresh"'),
      ).length
    : null;
  const counts = {
    tokenCount: tokens.length,
    protectedCount: tokens.filter((t) => t.tier === 'protected').length,
    scopedCount: tokens.filter((t) => t.tier === 'scoped').length,
    motionTokenCount: tokens.filter((t) => t.category === 'motion').length,
    pairCount: Array.isArray(tokensManifest.contrastPairs)
      ? tokensManifest.contrastPairs.length
      : 0,
    motionProofCount: Array.isArray(tokensManifest.motionProofs)
      ? tokensManifest.motionProofs.length
      : 0,
    componentCount: Array.isArray(contractsManifest.components)
      ? contractsManifest.components.length
      : 0,
    excludedCount: Array.isArray(contractsManifest.excludedPrimitives)
      ? contractsManifest.excludedPrimitives.length
      : 0,
    lintRuleCount: LINT_RULE_IDS.length,
    stylelintRuleCount: STYLELINT_RULE_IDS.length,
    pageCount,
  };

  const docs = [
    path.join(root, 'README.md'),
    path.join(root, 'DESIGN.md'),
    path.join(root, 'AGENTS.md'),
    path.join(root, 'examples', 'AGENTS.md'),
  ].filter((file) => fs.existsSync(file));

  const stalePhrases = [
    {
      re: /\bfive\s+(?:private\s+|workspace\s+)?packages\b/i,
      msg: 'stale "five packages" claim (6 packages ship)',
    },
    {
      re: /\bNothing is published to the public npm registry\b/i,
      msg: 'stale private-only registry claim',
    },
    {
      re: /\bnpx boundui\s+/i,
      msg: 'wrong unscoped "npx boundui" command (use "npx @boundui/cli")',
    },
    {
      re: /\btargets React 19\b/i,
      msg: 'stale "targets React 19" claim (supports React 18.3 and 19)',
    },
    {
      re: /\binstead of installing\b[^.\n]*\bpublic npm registry\b/i,
      msg: 'stale private-only registry claim in llms.txt',
    },
    {
      re: /\bReact 19 and Base UI\b/i,
      msg: 'stale "React 19 and Base UI" claim (supports React 18.3 and 19)',
    },
    { re: /\boutside v0\.1\b/i, msg: 'stale "outside v0.1" claim' },
  ];

  const proseScanFiles = [
    ...docs,
    path.join(root, 'site.config.ts'),
    path.join(root, 'packages', 'contracts', 'scripts', 'render-markdown.ts'),
    ...walkFiles(path.join(root, 'apps', 'web', 'src'), (f) => /\.(astro|tsx|ts)$/.test(f)),
    ...walkFiles(path.join(root, 'packages', 'cli', 'src'), (f) => /\.ts$/.test(f)),
  ].filter((file) => fs.existsSync(file));

  for (const file of docs) {
    const raw = fs.readFileSync(file, 'utf8');
    const rel = relative(file);
    for (const mismatch of findDocCountMismatches(raw, counts)) {
      report(
        rel,
        `Line ${mismatch.line}: cites ${mismatch.cited} ${mismatch.label}, but built manifest has ${mismatch.expected}.`,
      );
    }
  }

  for (const file of proseScanFiles) {
    const raw = fs.readFileSync(file, 'utf8');
    const rel = relative(file);
    for (const check of stalePhrases) {
      const m = check.re.exec(raw);
      if (m) {
        report(rel, `Line ${lineNumberAt(raw, m.index)}: ${check.msg}.`);
      }
    }
  }
}
