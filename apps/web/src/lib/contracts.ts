import contractsJson from '@boundui/contracts/contracts.json';
import type {
  ComponentBacking,
  ComponentContract,
  ComponentGroupId,
  ComponentGuidance,
  ComponentId,
  ComponentKeyboardShortcut,
  ComponentPropSpec,
  ComponentReplaces,
  ContractsManifest,
  ExcludedPrimitive,
} from '@boundui/contracts/literals';

export type {
  ComponentBacking,
  ComponentContract,
  ComponentGroupId,
  ComponentGuidance,
  ComponentId,
  ComponentKeyboardShortcut,
  ComponentPropSpec,
  ComponentReplaces,
  ContractsManifest,
  ExcludedPrimitive,
};

// Server only. The contracts build validates contracts.json with Zod.
const manifest = contractsJson as unknown as ContractsManifest;

export const CONTRACTS: readonly ComponentContract[] = manifest.components;

export const EXCLUDED_PRIMITIVES: readonly ExcludedPrimitive[] = manifest.excludedPrimitives;

export const BASE_UI_COMPONENT_COUNT = CONTRACTS.filter(
  (contract) => contract.backing.kind === 'base-ui',
).length;

export const NATIVE_COMPONENT_COUNT = CONTRACTS.filter(
  (contract) => contract.backing.kind === 'native',
).length;

export const BASE_UI_ENTRY_COUNT = new Set(
  CONTRACTS.flatMap((contract) =>
    contract.backing.kind === 'base-ui' ? contract.backing.entries : [],
  ),
).size;

export function contractById(id: string): ComponentContract {
  const contract = CONTRACTS.find((entry) => entry.id === id);
  if (!contract) throw new Error(`No component contract with id "${id}".`);
  return contract;
}
