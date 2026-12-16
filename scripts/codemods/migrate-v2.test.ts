import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { transformSource } from './migrate-v2.mjs';

function migrate(code: string) {
  const first = transformSource(code);
  // Every migration must be idempotent: a second pass finds nothing left to change.
  const second = transformSource(first.code);
  expect(second.changed).toBe(false);
  expect(second.code).toBe(first.code);
  return first;
}

describe('Button intent to variant', () => {
  it('maps intent="danger" to variant="destructive" and keeps quotes and comments', () => {
    const source = [
      "import { Button } from '@boundui/ui';",
      '',
      'export function Toolbar() {',
      '  return (',
      '    // Destructive actions stay last.',
      "    <Button size='sm' intent='danger' /* legacy */ onClick={remove}>",
      '      Delete',
      '    </Button>',
      '  );',
      '}',
      '',
    ].join('\n');

    const result = migrate(source);
    expect(result.changed).toBe(true);
    expect(result.code).toBe(source.replace("intent='danger'", "variant='destructive'"));
    expect(result.changes).toEqual(['6:23 Button intent="danger" -> variant="destructive"']);
  });

  it('maps the other intents, handles aliases, and skips buttons that already set variant', () => {
    const source = [
      "import { Button as BoundButton } from '@boundui/ui';",
      'const a = <BoundButton intent="primary">A</BoundButton>;',
      'const b = <BoundButton intent={"ghost"}>B</BoundButton>;',
      'const c = <BoundButton intent="danger" variant="secondary">C</BoundButton>;',
      'const d = <BoundButton intent={dynamicIntent}>D</BoundButton>;',
    ].join('\n');

    const { code } = migrate(source);
    expect(code).toContain('<BoundButton variant="primary">A');
    expect(code).toContain('<BoundButton variant={"ghost"}>B');
    expect(code).toContain('<BoundButton intent="danger" variant="secondary">C');
    expect(code).toContain('<BoundButton intent={dynamicIntent}>D');
  });

  it('leaves Buttons from other libraries alone', () => {
    const source = 'import { Button } from \'other-ui\';\nconst a = <Button intent="danger" />;\n';
    expect(transformSource(source)).toEqual({
      code: source,
      changed: false,
      changes: [],
      manual: [],
    });
  });
});

describe('parser selection by extension', () => {
  const genericArrow = [
    "import { Button } from '@boundui/ui';",
    'export const id = <T>(x: T) => x;',
    'export const save = <Button>(x: Button) => x;',
    '',
  ].join('\n');

  it('parses generic arrow functions in plain .ts, .mts, and .cts files', () => {
    for (const filename of ['util.ts', 'util.mts', 'util.cts']) {
      expect(transformSource(genericArrow, { filename })).toMatchObject({
        changed: false,
        manual: [],
      });
    }
  });

  it('keeps JSX parsing for .tsx, .jsx, .js, .mjs, and .cjs files', () => {
    const source =
      'import { Button } from \'@boundui/ui\';\nconst a = <Button intent="danger">X</Button>;\n';
    for (const filename of ['a.tsx', 'a.jsx', 'a.js', 'a.mjs', 'a.cjs']) {
      expect(transformSource(source, { filename }).code).toContain('variant="destructive"');
    }
    expect(() => transformSource(source, { filename: 'a.ts' })).toThrow();
  });
});

describe('manual review reporting', () => {
  it('reports every v1 call site it cannot migrate safely, with its line', () => {
    const source = [
      "import { Button, Dialog } from '@boundui/ui';",
      "import * as UI from '@boundui/ui';",
      'const a = <Button intent={dynamicIntent}>A</Button>;',
      'const b = <Button intent="loud">B</Button>;',
      'const c = <Button intent="danger" variant="secondary">C</Button>;',
      'const d = <Dialog confirmDestructive={isRisky} title="D" />;',
      'const e = <UI.Button intent="danger">E</UI.Button>;',
      'const f = <UI.Dialog confirmDestructive title="F" />;',
      'const g = <UI.Button variant="primary">G</UI.Button>;',
    ].join('\n');

    const result = migrate(source);
    expect(result.changed).toBe(false);
    expect(result.manual.map((item) => item.line)).toEqual([3, 4, 5, 6, 7, 8]);
    expect(result.manual[0]?.reason).toMatch(/intent is dynamic/);
    expect(result.manual[1]?.reason).toMatch(/intent="loud" has no v2 variant/);
    expect(result.manual[2]?.reason).toMatch(/both intent and variant/);
    expect(result.manual[3]?.reason).toMatch(/confirmDestructive is dynamic/);
    expect(result.manual[4]?.reason).toMatch(/UI\.Button intent goes through a namespace import/);
    expect(result.manual[5]?.reason).toMatch(
      /UI\.Dialog confirmDestructive goes through a namespace/,
    );
  });

  it('migrates safe call sites in the same file as manual ones', () => {
    const source = [
      "import { Button } from '@boundui/ui';",
      'const a = <Button intent="ghost">A</Button>;',
      'const b = <Button intent={x}>B</Button>;',
    ].join('\n');
    const result = migrate(source);
    expect(result.code).toContain('<Button variant="ghost">A');
    expect(result.manual).toEqual([{ line: 3, reason: expect.stringMatching(/dynamic/) }]);
  });
});

describe('AlertDialog binding collisions', () => {
  it('aliases the new import when the file already binds AlertDialog', () => {
    const source = [
      "import { Dialog } from '@boundui/ui';",
      "import { AlertDialog } from './legacy';",
      'export const Confirm = () => <Dialog confirmDestructive title="Delete?" />;',
      'export const Old = () => <AlertDialog />;',
    ].join('\n');

    const result = migrate(source);
    expect(result.code).toBe(
      [
        "import { AlertDialog as BoundAlertDialog } from '@boundui/ui';",
        "import { AlertDialog } from './legacy';",
        'export const Confirm = () => <BoundAlertDialog title="Delete?" />;',
        'export const Old = () => <AlertDialog />;',
      ].join('\n'),
    );
    expect(result.changes).toContain('1:1 import AlertDialog as BoundAlertDialog from @boundui/ui');
  });

  it('picks a further free alias when BoundAlertDialog is also taken', () => {
    const source = [
      "import { Dialog } from '@boundui/ui';",
      'const AlertDialog = 1;',
      'const BoundAlertDialog = 2;',
      'export const Confirm = () => <Dialog confirmDestructive title="Delete?" />;',
    ].join('\n');
    const { code } = migrate(source);
    expect(code).toContain("import { AlertDialog as BoundAlertDialog2 } from '@boundui/ui';");
    expect(code).toContain('<BoundAlertDialog2 title="Delete?" />');
  });
});

describe('Dialog confirmDestructive to AlertDialog', () => {
  it('rewrites both tags and swaps the import when no Dialog remains', () => {
    const source = [
      "import { Button, Dialog } from '@boundui/ui';",
      '',
      'export const Confirm = () => (',
      '  <Dialog',
      '    confirmDestructive',
      '    title="Delete token?" // shown verbatim',
      '  >',
      '    <Button intent="danger">Delete</Button>',
      '  </Dialog>',
      ');',
      '',
    ].join('\n');

    const result = migrate(source);
    expect(result.code).toBe(
      [
        "import { Button, AlertDialog } from '@boundui/ui';",
        '',
        'export const Confirm = () => (',
        '  <AlertDialog',
        '    title="Delete token?" // shown verbatim',
        '  >',
        '    <Button variant="destructive">Delete</Button>',
        '  </AlertDialog>',
        ');',
        '',
      ].join('\n'),
    );
    expect(result.changes).toContain('1:1 import AlertDialog from @boundui/ui');
    expect(result.changes).toContain('1:1 drop unused Dialog import');
  });

  it('keeps Dialog imported when a plain Dialog remains in the same file', () => {
    const source = [
      "import { Dialog } from '@boundui/ui';",
      'export const Both = () => (',
      '  <>',
      '    <Dialog title="Settings">Body</Dialog>',
      '    <Dialog confirmDestructive title="Delete?" />',
      '  </>',
      ');',
    ].join('\n');

    const { code } = migrate(source);
    expect(code).toContain("import { Dialog, AlertDialog } from '@boundui/ui';");
    expect(code).toContain('<Dialog title="Settings">Body</Dialog>');
    expect(code).toContain('<AlertDialog title="Delete?" />');
  });

  it('reuses an existing AlertDialog import and drops the now unused Dialog specifier', () => {
    const source = [
      "import { AlertDialog, Dialog, Badge } from '@boundui/ui';",
      'const x = <Dialog confirmDestructive={true} title="A" />;',
    ].join('\n');

    const { code } = migrate(source);
    expect(code).toBe(
      [
        "import { AlertDialog, Badge } from '@boundui/ui';",
        'const x = <AlertDialog title="A" />;',
      ].join('\n'),
    );
  });

  it('only strips confirmDestructive={false} and leaves dynamic flags for review', () => {
    const source = [
      "import { Dialog } from '@boundui/ui';",
      'const a = <Dialog confirmDestructive={false} title="A" />;',
      'const b = <Dialog confirmDestructive={isRisky} title="B" />;',
    ].join('\n');

    const { code } = migrate(source);
    expect(code).toContain('<Dialog title="A" />');
    expect(code).toContain('<Dialog confirmDestructive={isRisky} title="B" />');
    expect(code).toContain("import { Dialog } from '@boundui/ui';");
  });
});

describe('CLI', () => {
  const script = path.resolve(import.meta.dirname, 'migrate-v2.mjs');
  const V1_BUTTON =
    'import { Button } from \'@boundui/ui\';\nconst a = <Button intent="danger">X</Button>;\n';
  const run = (args: string[], scriptPath = script) =>
    spawnSync(process.execPath, [scriptPath, ...args], { encoding: 'utf8' });

  /** Runs `body` with a fresh temp directory and removes it afterwards, links first. */
  function withTempDir(body: (dir: string) => void) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migrate-v2-'));
    try {
      body(dir);
    } finally {
      // Unlink links before the recursive delete so it can never descend through one.
      for (const entry of fs.readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
        const full = path.join(dir, entry);
        if (fs.lstatSync(full, { throwIfNoEntry: false })?.isSymbolicLink()) fs.rmSync(full);
      }
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  it('reports in dry run and rewrites files with --write', () => {
    withTempDir((dir) => {
      const file = path.join(dir, 'Toolbar.tsx');
      fs.writeFileSync(file, V1_BUTTON);

      const dryRun = run([dir]);
      expect(dryRun.status).toBe(0);
      expect(dryRun.stdout).toContain('1 file(s) would change');
      expect(fs.readFileSync(file, 'utf8')).toBe(V1_BUTTON);

      const applied = run(['--write', dir]);
      expect(applied.status).toBe(0);
      expect(fs.readFileSync(file, 'utf8')).toContain('<Button variant="destructive">');
    });
  });

  it('rejects unknown flags with exit code 1 and usage, without touching files', () => {
    withTempDir((dir) => {
      const file = path.join(dir, 'Toolbar.tsx');
      fs.writeFileSync(file, V1_BUTTON);
      const result = run(['--wirte', dir]);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('Unknown option --wirte');
      expect(result.stderr).toContain('Usage:');
      expect(fs.readFileSync(file, 'utf8')).toBe(V1_BUTTON);
    });
  });

  it('exits 2 and lists manual items, including .astro files that import @boundui/ui', () => {
    withTempDir((dir) => {
      fs.writeFileSync(
        path.join(dir, 'Dynamic.tsx'),
        "import { Button } from '@boundui/ui';\nconst a = <Button intent={tone}>X</Button>;\n",
      );
      fs.writeFileSync(
        path.join(dir, 'Page.astro'),
        '---\nimport { Button } from \'@boundui/ui\';\n---\n<Button intent="danger" />\n',
      );
      fs.writeFileSync(path.join(dir, 'Plain.astro'), '<p>No system import.</p>\n');

      const result = run([dir]);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('Manual review needed for 2 call site(s)');
      expect(result.stderr).toContain('1 skipped .astro file(s)');
      expect(result.stderr).toMatch(/Dynamic\.tsx:2 Button intent is dynamic/);
      expect(result.stderr).toMatch(/Page\.astro imports @boundui\/ui/);
      expect(result.stderr).not.toContain('Plain.astro');
    });
  });

  it('skips node_modules, dist, .git, and .astro by name and never follows symbolic links', () => {
    withTempDir((dir) => {
      const project = path.join(dir, 'project');
      const outside = path.join(dir, 'outside');
      fs.mkdirSync(outside);
      fs.writeFileSync(path.join(outside, 'Outside.tsx'), V1_BUTTON);
      for (const name of ['node_modules', 'dist', '.git', '.astro']) {
        fs.mkdirSync(path.join(project, name), { recursive: true });
        fs.writeFileSync(path.join(project, name, 'Skipped.tsx'), V1_BUTTON);
      }
      // A link named like a normal folder, and a link named like a skipped folder.
      fs.mkdirSync(path.join(project, 'build'));
      fs.symlinkSync(outside, path.join(project, 'linked'), 'junction');
      fs.symlinkSync(outside, path.join(project, 'build', 'dist'), 'junction');

      const result = run(['--write', project]);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('Migrated 0 file(s).');
      expect(result.stdout).toContain('linked: skipped symbolic link.');
      expect(fs.readFileSync(path.join(outside, 'Outside.tsx'), 'utf8')).toBe(V1_BUTTON);
      for (const name of ['node_modules', 'dist', '.git', '.astro']) {
        expect(fs.readFileSync(path.join(project, name, 'Skipped.tsx'), 'utf8')).toBe(V1_BUTTON);
      }
    });
  });

  it('runs main() when launched through a junction or symlinked path', () => {
    withTempDir((dir) => {
      const linkedDir = path.join(dir, 'codemods-link');
      fs.symlinkSync(path.dirname(script), linkedDir, 'junction');
      const result = run([], path.join(linkedDir, path.basename(script)));
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('Usage:');
    });
  });

  it.runIf(process.platform === 'win32')('runs main() when the drive letter case differs', () => {
    const flipped = script.replace(/^[a-z]/i, (drive) =>
      drive === drive.toUpperCase() ? drive.toLowerCase() : drive.toUpperCase(),
    );
    const result = run([], flipped);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Usage:');
  });
});
