/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { screen, waitFor } from '@testing-library/react';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import * as ui from '../src/index';
import { renderUi } from './render';

// Reads the built manifest every consumer sees; run `npm run build:contracts` first (ci:check does).
const UI_DIR = path.resolve(import.meta.dirname, '..');
const CONTRACTS_JSON = path.resolve(UI_DIR, '../contracts/dist/contracts.json');

interface ContractProp {
  readonly name: string;
  readonly type: string;
  readonly required: boolean;
  readonly defaultValue?: string;
}

interface Contract {
  readonly id: string;
  readonly displayName: string;
  readonly whenToUse: string;
  readonly props: readonly ContractProp[];
  readonly usageExample: string;
}

function loadContracts(): readonly Contract[] {
  if (!fs.existsSync(CONTRACTS_JSON)) {
    throw new Error('Missing contracts.json; run npm run build:contracts before the test suite.');
  }
  return (JSON.parse(fs.readFileSync(CONTRACTS_JSON, 'utf8')) as { components: Contract[] })
    .components;
}

const contracts = loadContracts();

describe('contract usage examples', () => {
  // Examples import a few app-local helpers; these fixtures give them real types to check against.
  const EXAMPLE_DIR = path.join(UI_DIR, 'tests', 'contract-examples');
  const FIXTURES: Readonly<Record<string, string>> = {
    'icons.tsx': [
      "type IconProps = { 'aria-hidden'?: boolean };",
      'export const TrashIcon = (_props: IconProps) => null;',
      'export const CopyIcon = (_props: IconProps) => null;',
    ].join('\n'),
    'commands.ts': [
      "import type { CommandItem } from '@boundui/ui';",
      'export const COMMANDS: readonly CommandItem[] = [];',
    ].join('\n'),
    'sections.tsx': [
      'export const PropsTable = () => null;',
      'export const KeyboardTable = () => null;',
      'export const UsageBlock = () => null;',
    ].join('\n'),
  };

  const virtualFiles = new Map<string, string>();
  const key = (file: string) => path.resolve(file).toLowerCase();
  const exampleFile = (id: string) => path.join(EXAMPLE_DIR, `${id}.tsx`);
  for (const [name, source] of Object.entries(FIXTURES)) {
    virtualFiles.set(key(path.join(EXAMPLE_DIR, name)), source);
  }
  for (const contract of contracts) {
    virtualFiles.set(key(exampleFile(contract.id)), contract.usageExample);
  }

  // Same strictness as the package itself, with @boundui/ui pointing at the source barrel.
  const config = ts.getParsedCommandLineOfConfigFile(
    path.join(UI_DIR, 'tsconfig.json'),
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (d) => {
        throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
      },
    },
  );
  const options: ts.CompilerOptions = {
    ...config?.options,
    noEmit: true,
    paths: {
      '@boundui/ui': [path.join(UI_DIR, 'src', 'index.ts')],
      '@boundui/ui/date-picker': [path.join(UI_DIR, 'src', 'date-picker.ts')],
    },
  };
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile, getSourceFile, directoryExists } = host;
  host.fileExists = (file) => virtualFiles.has(key(file)) || fileExists(file);
  host.readFile = (file) => virtualFiles.get(key(file)) ?? readFile(file);
  host.directoryExists = (dir) =>
    key(dir) === key(EXAMPLE_DIR) || (directoryExists?.(dir) ?? ts.sys.directoryExists(dir));
  host.getSourceFile = (file, language, ...rest) => {
    const source = virtualFiles.get(key(file));
    return source === undefined
      ? getSourceFile(file, language, ...rest)
      : ts.createSourceFile(file, source, language, true);
  };
  const program = ts.createProgram({
    rootNames: [
      path.join(UI_DIR, 'src', 'vite-env.d.ts'),
      ...contracts.map((c) => exampleFile(c.id)),
    ],
    options,
    host,
  });

  it.each(contracts.map((c) => [c.id, c] as const))(
    '%s usageExample compiles against the @boundui/ui prop types',
    (_id, contract) => {
      const sourceFile = program.getSourceFile(exampleFile(contract.id));
      if (sourceFile === undefined) throw new Error(`${contract.id} example was not loaded.`);
      const diagnostics = [
        ...program.getSyntacticDiagnostics(sourceFile),
        ...program.getSemanticDiagnostics(sourceFile),
      ].map((d) => {
        const line = sourceFile.getLineAndCharacterOfPosition(d.start ?? 0).line + 1;
        return `line ${line}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`;
      });
      expect(diagnostics).toEqual([]);
    },
  );
});

describe('documented defaults match the implementation', () => {
  // Implementations read defaults from a destructured parameter typed with the public interface.
  const INTERFACES: Readonly<Record<string, readonly string[]>> = {
    Toast: ['ToastProviderProps', 'ToastMessage'],
  };
  const interfacesOf = (contract: Contract) =>
    INTERFACES[contract.displayName] ?? [`${contract.displayName}Props`];

  const seen = new Set<string>();
  const defaults = new Map<string, Map<string, string>>();
  const componentsDir = path.join(UI_DIR, 'src', 'components');
  for (const entry of fs.readdirSync(componentsDir, { recursive: true, encoding: 'utf8' })) {
    if (!entry.endsWith('.tsx')) continue;
    const file = path.join(componentsDir, entry);
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
    const recordDefaults = (iface: string, param: ts.ParameterDeclaration) => {
      seen.add(iface);
      if (ts.isObjectBindingPattern(param.name)) {
        const found = defaults.get(iface) ?? new Map<string, string>();
        for (const element of param.name.elements) {
          if (element.initializer === undefined) continue;
          const name = (element.propertyName ?? element.name).getText(source);
          found.set(name, element.initializer.getText(source));
        }
        defaults.set(iface, found);
      }
    };
    const visit = (node: ts.Node) => {
      if (
        ts.isParameter(node) &&
        node.type &&
        ts.isTypeReferenceNode(node.type) &&
        ts.isIdentifier(node.type.typeName)
      ) {
        recordDefaults(node.type.typeName.text, node);
      } else if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'forwardRef' &&
        node.typeArguments &&
        node.typeArguments.length >= 2 &&
        node.arguments.length >= 1
      ) {
        const propsArg = node.typeArguments[1];
        const renderFn = node.arguments[0];
        let iface: string | undefined;
        if (propsArg && ts.isTypeReferenceNode(propsArg) && ts.isIdentifier(propsArg.typeName)) {
          if (
            propsArg.typeName.text === 'Omit' &&
            propsArg.typeArguments?.[0] &&
            ts.isTypeReferenceNode(propsArg.typeArguments[0]) &&
            ts.isIdentifier(propsArg.typeArguments[0].typeName)
          ) {
            iface = propsArg.typeArguments[0].typeName.text;
          } else {
            iface = propsArg.typeName.text;
          }
        }
        if (
          iface &&
          renderFn &&
          (ts.isFunctionExpression(renderFn) || ts.isArrowFunction(renderFn)) &&
          renderFn.parameters[0]
        ) {
          recordDefaults(iface, renderFn.parameters[0]);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }

  it.each(contracts.map((c) => [c.id, c] as const))(
    '%s defaultValue strings equal the implementation defaults',
    (_id, contract) => {
      const implemented = new Map<string, string>();
      for (const iface of interfacesOf(contract)) {
        expect(seen.has(iface), `${iface} is never used as a component parameter`).toBe(true);
        for (const [name, value] of defaults.get(iface) ?? []) implemented.set(name, value);
      }
      for (const prop of contract.props) {
        const actual = implemented.get(prop.name);
        const where = `${contract.id}.${prop.name}`;
        if (prop.defaultValue === undefined) {
          expect(actual, `${where} has an undocumented default`).toBeUndefined();
        } else if (actual === undefined) {
          // An omitted boolean is undefined, which every component treats as false.
          expect(prop.type, where).toContain('boolean');
          expect(prop.defaultValue, where).toBe('false');
        } else {
          expect(prop.defaultValue, where).toBe(actual);
        }
      }
      const documented = new Set(contract.props.map((p) => p.name));
      expect([...implemented.keys()].filter((name) => !documented.has(name))).toEqual([]);
    },
  );
});

describe('documented trigger usage renders valid HTML', () => {
  const triggerContracts = contracts.filter((c) => c.props.some((p) => p.name === 'trigger'));
  const MODULES: Readonly<Record<string, unknown>> = {
    '@boundui/ui': ui,
    react: React,
    'react/jsx-runtime': jsxRuntime,
  };

  /** Returns the trigger attribute the example passes to the documented component. */
  function documentedTrigger(contract: Contract): ts.JsxAttribute {
    const source = ts.createSourceFile(
      `${contract.id}.tsx`,
      contract.usageExample,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    let found: ts.JsxAttribute | undefined;
    const visit = (node: ts.Node) => {
      if (
        (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) &&
        node.tagName.getText(source) === contract.displayName
      ) {
        found ??= node.attributes.properties
          .filter(ts.isJsxAttribute)
          .find((attr) => attr.name.getText(source) === 'trigger');
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    if (found === undefined) throw new Error(`${contract.id} usageExample never passes trigger.`);
    return found;
  }

  /** Compiles the example and returns its exported component, wired to the real @boundui/ui. */
  function exampleComponent(contract: Contract): React.ComponentType {
    const { outputText } = ts.transpileModule(contract.usageExample, {
      fileName: `${contract.id}.tsx`,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    });
    const exports: Record<string, unknown> = {};
    const require = (id: string) => {
      if (!(id in MODULES)) throw new Error(`${contract.id} example imports unmocked ${id}.`);
      return MODULES[id];
    };
    new Function('require', 'exports', outputText)(require, exports);
    const component = Object.values(exports).find((value) => typeof value === 'function');
    if (component === undefined) throw new Error(`${contract.id} example exports no component.`);
    return component as React.ComponentType;
  }

  it('documents a trigger on exactly the components that render their own trigger button', () => {
    expect(triggerContracts.map((c) => c.id)).toEqual([
      'dialog',
      'alert-dialog',
      'drawer',
      'menu',
      'popover',
      'collapsible',
    ]);
  });

  it.each(triggerContracts.map((c) => [c.id, c] as const))(
    '%s example passes label text and never nests a button',
    async (_id, contract) => {
      const attr = documentedTrigger(contract);
      expect(attr.initializer && ts.isStringLiteral(attr.initializer)).toBe(true);
      const label = (attr.initializer as ts.StringLiteral).text;

      const Example = exampleComponent(contract);
      const { user } = renderUi(<Example />);
      expect(document.querySelector('button button')).toBeNull();

      await user.click(screen.getByRole('button', { name: label }));
      await waitFor(() =>
        expect(
          document.querySelector(
            '[role="dialog"], [role="alertdialog"], [role="menu"], button[aria-expanded="true"]',
          ),
        ).not.toBeNull(),
      );
      expect(document.querySelector('button button')).toBeNull();
    },
  );
});

describe('Field contract lists every Field-integrated control', () => {
  it('matches every @boundui/ui component that reads Field context directly or via LabeledControl', () => {
    const componentsDir = path.join(UI_DIR, 'src', 'components');
    const integrated: string[] = [];
    for (const entry of fs.readdirSync(componentsDir, { recursive: true, encoding: 'utf8' })) {
      if (!entry.endsWith('.tsx')) continue;
      const base = path.basename(entry, '.tsx');
      if (base === 'Field' || base === 'LabeledControl') continue;
      const text = fs.readFileSync(path.join(componentsDir, entry), 'utf8');
      if (/\b(useFieldContext|LabeledControl)\b/.test(text)) {
        integrated.push(base);
      }
    }
    const fieldContract = contracts.find((c) => c.id === 'field');
    expect(fieldContract).toBeDefined();
    expect(integrated.length).toBeGreaterThanOrEqual(7);
    for (const name of integrated) {
      expect(fieldContract?.whenToUse, `Field.whenToUse missing ${name}`).toContain(name);
    }
  });
});
