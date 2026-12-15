import { AppShell } from '../components/AppShell';
import { TokenWorkbench, useTokenSelection } from '../components/TokenWorkbench';
import type { ShellData } from '../lib/shell';

export default function WorkbenchRoute({ shell }: { shell: ShellData }) {
  const {
    view,
    setView,
    selected,
    scrollRequest,
    selectFromFoundations,
    selectFromLedger,
    selectFromCommand,
    inspectorOpen,
    onInspectorOpenChange,
  } = useTokenSelection();

  return (
    <AppShell shell={shell} onTokenCommand={selectFromCommand}>
      <TokenWorkbench
        view={view}
        onViewChange={setView}
        selected={selected}
        scrollRequest={scrollRequest}
        onSelectFromFoundations={selectFromFoundations}
        onSelectFromLedger={selectFromLedger}
        inspectorOpen={inspectorOpen}
        onInspectorOpenChange={onInspectorOpenChange}
      />
    </AppShell>
  );
}
