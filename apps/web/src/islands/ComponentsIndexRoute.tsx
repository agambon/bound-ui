import { AppShell } from '../components/AppShell';
import { ComponentCatalog, type CatalogGroup } from '../components/ComponentCatalog';
import type { ExcludedPrimitive } from '../lib/contracts';
import type { ShellData } from '../lib/shell';

export default function ComponentsIndexRoute({
  shell,
  groups,
  excludedPrimitives,
}: {
  shell: ShellData;
  groups: readonly CatalogGroup[];
  excludedPrimitives: readonly ExcludedPrimitive[];
}) {
  return (
    <AppShell shell={shell}>
      <ComponentCatalog groups={groups} excludedPrimitives={excludedPrimitives} />
    </AppShell>
  );
}
