import type { ComponentGroupId, ComponentId } from './index.js';

// Pure TypeScript shapes mirroring packages/contracts/src/schemas/index.ts without pulling Zod.

export interface ComponentKeyboardShortcut {
  readonly key: string;
  readonly effect: string;
}

export interface ComponentPropSpec {
  readonly name: string;
  readonly type: string;
  readonly required: boolean;
  readonly defaultValue?: string | undefined;
  readonly description: string;
}

export interface ComponentGuidance {
  readonly doText: string;
  readonly dontText: string;
}

export type ComponentBacking =
  | {
      readonly kind: 'base-ui';
      readonly entries: readonly string[];
      readonly note?: string | undefined;
    }
  | {
      readonly kind: 'native';
      readonly element: string;
    };

export interface ComponentReplaces {
  readonly element: string;
  readonly inputTypes?: readonly string[] | undefined;
}

export interface ExcludedPrimitive {
  readonly entry: string;
  readonly reason: string;
  readonly useInstead: string;
}

export interface ComponentContract {
  readonly id: ComponentId;
  readonly displayName: string;
  readonly group: ComponentGroupId;
  readonly importPath: string;
  readonly baseUiPrimitive: string;
  readonly backing: ComponentBacking;
  readonly replaces?: ComponentReplaces | undefined;
  readonly requiresLabel: boolean;
  readonly summary: string;
  readonly whenToUse: string;
  readonly whenNotToUse: string;
  readonly compileTimeGuards: readonly string[];
  readonly props: readonly ComponentPropSpec[];
  readonly keyboardMap: readonly ComponentKeyboardShortcut[];
  readonly guidance: readonly ComponentGuidance[];
  readonly usageExample: string;
}

export interface ContractsManifest {
  readonly schemaVersion: 1;
  readonly generatedAt: string;
  readonly baseUiVersion?: string | undefined;
  readonly components: readonly ComponentContract[];
  readonly excludedPrimitives: readonly ExcludedPrimitive[];
}
