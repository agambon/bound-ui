import {
  COMPONENT_GROUP_IDS,
  COMPONENT_GROUP_META,
  type ComponentGroupId,
  type ComponentId,
} from '@boundui/contracts/literals';
import { CONTRACTS } from './contracts';

export interface ComponentGroup {
  readonly id: ComponentGroupId;
  readonly name: string;
  readonly shortLabel: string;
  readonly ids: readonly ComponentId[];
}

/** Catalog grouping derived from each contract's group; every governed id appears exactly once. */
export const COMPONENT_GROUPS: readonly ComponentGroup[] = COMPONENT_GROUP_IDS.map((id) => {
  const meta = COMPONENT_GROUP_META[id];
  return {
    id,
    name: meta.label,
    shortLabel: meta.shortLabel,
    ids: CONTRACTS.filter((contract) => contract.group === id).map((contract) => contract.id),
  };
});
