import { AppShell } from '../components/AppShell';
import { DemoPage } from '../components/DemoPage';
import type { ShellData } from '../lib/shell';

export default function DemoRoute({ shell }: { shell: ShellData }) {
  return (
    <AppShell shell={shell}>
      <DemoPage />
    </AppShell>
  );
}
