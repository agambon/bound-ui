import { describe, expect, it } from 'vitest';
import {
  commentProse,
  decodeDashEntities,
  findDocCountMismatches,
  findProseIssues,
  markdownProse,
  stripTagsAndCode,
} from './check-hygiene.mjs';

const COUNTS = {
  tokenCount: 189,
  protectedCount: 153,
  scopedCount: 36,
  motionTokenCount: 19,
  pairCount: 316,
  motionProofCount: 8,
  componentCount: 39,
  excludedCount: 10,
  lintRuleCount: 15,
  stylelintRuleCount: 13,
  pageCount: 47,
};

describe('check-hygiene doc count parity', () => {
  it('flags stale counts across every tracked inventory metric with exact line numbers', () => {
    const staleDoc = [
      'Line 1: ships a 188-token manifest and `187` OKLCH tokens.',
      'Line 2: `150` protected tokens and Protected tokens (151).',
      'Line 3: `35` scoped tokens and Scoped tokens (`34` total).',
      'Line 4: `310` verified contrast pairs. All `311` pass.',
      'Line 5: **38 locked React components**, `37` interactive component pages, per component (`36`).',
      'Line 6: `9` excluded Base UI primitives and `8` documented exclusions in `EXCLUDED_PRIMITIVES`.',
      'Line 7: `14` lint rules, all `14` rules, and a 14-rule core.',
      'Line 8: `12` CSS rules and `11` Stylelint rules.',
      'Line 9: **46 static pages** and (`45` pages).',
      'Line 10: `18` motion tokens, `17` protected motion tokens, `7` motion proofs, and `6` verified motion proofs.',
    ].join('\n');

    const mismatches = findDocCountMismatches(staleDoc, COUNTS);
    expect(mismatches).toEqual(
      expect.arrayContaining([
        { line: 1, cited: 188, expected: 189, label: 'tokens' },
        { line: 1, cited: 187, expected: 189, label: 'tokens' },
        { line: 2, cited: 150, expected: 153, label: 'protected tokens' },
        { line: 2, cited: 151, expected: 153, label: 'protected tokens' },
        { line: 3, cited: 35, expected: 36, label: 'scoped tokens' },
        { line: 3, cited: 34, expected: 36, label: 'scoped tokens' },
        { line: 4, cited: 310, expected: 316, label: 'contrast pairs' },
        { line: 4, cited: 311, expected: 316, label: 'contrast pairs' },
        { line: 5, cited: 38, expected: 39, label: 'governed components' },
        { line: 5, cited: 37, expected: 39, label: 'governed components' },
        { line: 5, cited: 36, expected: 39, label: 'governed components' },
        { line: 6, cited: 9, expected: 10, label: 'excluded Base UI primitives' },
        { line: 6, cited: 8, expected: 10, label: 'excluded Base UI primitives' },
        { line: 7, cited: 14, expected: 15, label: 'lint rules' },
        { line: 8, cited: 12, expected: 13, label: 'CSS rules' },
        { line: 8, cited: 11, expected: 13, label: 'CSS rules' },
        { line: 9, cited: 46, expected: 47, label: 'static pages' },
        { line: 9, cited: 45, expected: 47, label: 'static pages' },
        { line: 10, cited: 18, expected: 19, label: 'motion tokens' },
        { line: 10, cited: 17, expected: 19, label: 'motion tokens' },
        { line: 10, cited: 7, expected: 8, label: 'motion proofs' },
        { line: 10, cited: 6, expected: 8, label: 'motion proofs' },
      ]),
    );
  });

  it('never false-positives on qualified counts, sub-counts, product versions, decimals, or fenced code blocks', () => {
    const cleanDoc = [
      'Returns up to 50 tokens per query (or up to `50` tokens).',
      'Some of the 153 protected entries and of the `150` protected subset.',
      'Built for React 19 components, React `19` components, and Base UI 1.9.0 components.',
      'Uses Base UI `1.9.0` components, Vite 8 components, and 10 native HTML components.',
      'Ships Astro 7 pages, ESLint 10 rules, Stylelint 18 rules, and Node 22 tokens.',
      'Decimals like 1.5 tokens and versioned names like v19 components are ignored.',
      'Sub-counts: `19` protected motion tokens, `19` motion tokens, `8` build-time motion proofs, `3` motion rules, `5` fixable CSS rules, and `8` core pages.',
      'Valid totals: 189 OKLCH tokens, `153` protected, `36` scoped, `316` verified contrast pairs.',
      'Valid totals: 39 locked React components, `10` excluded Base UI primitives, 15 lint rules, 13 CSS rules, `47` static pages.',
      '```md',
      '999 tokens and 99 components and 12 static pages and 99 motion tokens inside a fenced example.',
      '```',
    ].join('\n');

    expect(findDocCountMismatches(cleanDoc, COUNTS)).toEqual([]);
  });

  it('preserves line numbers after fenced code blocks and skips page count when dist is absent', () => {
    const doc = [
      'Intro line.',
      '```md',
      '999 tokens inside code fence.',
      '99 components inside code fence.',
      '```',
      'Stale after fence: 188 tokens and 46 static pages.',
    ].join('\n');

    expect(findDocCountMismatches(doc, COUNTS)).toEqual([
      { line: 6, cited: 188, expected: 189, label: 'tokens' },
      { line: 6, cited: 46, expected: 47, label: 'static pages' },
    ]);

    expect(findDocCountMismatches(doc, { ...COUNTS, pageCount: null })).toEqual([
      { line: 6, cited: 188, expected: 189, label: 'tokens' },
    ]);
  });
});

describe('check-hygiene dash and HTML entity detection', () => {
  it('decodes named and numeric dash HTML entities case-insensitively', () => {
    expect(decodeDashEntities('a&mdash;b')).toBe('a\u2014b');
    expect(decodeDashEntities('a&MDASH;b')).toBe('a\u2014b');
    expect(decodeDashEntities('a&ndash;b')).toBe('a\u2013b');
    expect(decodeDashEntities('a&#8212;b')).toBe('a\u2014b');
    expect(decodeDashEntities('a&#08211;b')).toBe('a\u2013b');
    expect(decodeDashEntities('a&#x2014;b')).toBe('a\u2014b');
    expect(decodeDashEntities('a&#X2013;b')).toBe('a\u2013b');
  });

  it('flags encoded dash entities in prose and stripped HTML while ignoring code blocks', () => {
    for (const sample of [
      'Alpha&mdash;beta',
      'Alpha&ndash;beta',
      'Alpha&#8212;beta',
      'Alpha&#8211;beta',
      'Alpha&#x2014;beta',
      'Alpha&#x2013;beta',
    ]) {
      expect(findProseIssues(sample), sample).toContain('Contains em dash or en dash in prose.');
    }

    const htmlWithEntity =
      '<main><p>Readable prose&mdash;with dash.</p><p>And&#8212;numeric.</p></main>';
    expect(findProseIssues(stripTagsAndCode(htmlWithEntity))).toContain(
      'Contains em dash or en dash in prose.',
    );

    const htmlCodeOnly = '<main><p>Clean prose.</p><code>&mdash;</code><pre>&#8212;</pre></main>';
    expect(findProseIssues(stripTagsAndCode(htmlCodeOnly))).toEqual([]);

    const mdCodeOnly = 'Clean prose with `&mdash;` inline and:\n```\n&#8212;\n```\n';
    expect(findProseIssues(markdownProse(mdCodeOnly))).toEqual([]);
  });

  it('flags prose spaced hyphens while allowing math subtraction, markdown list markers, and backticked comment math', () => {
    expect(findProseIssues('Alpha - beta')).toContain('Contains prose spaced hyphen.');
    expect(findProseIssues('10 - 2 = 8')).toEqual([]);
    expect(findProseIssues('- list item')).toEqual([]);
    expect(
      findProseIssues(commentProse('Decay envelope `|x(t) - 1| > 0.01` stops scanning.')),
    ).toEqual([]);
    expect(findProseIssues(commentProse('Prose - dash outside `x - 1` still fails.'))).toContain(
      'Contains prose spaced hyphen.',
    );
  });
});
