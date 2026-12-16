import { AppShell } from '../components/AppShell';
import { EvalsPage } from '../components/EvalsPage';
import type { ShellData } from '../lib/shell';

export default function EvalsRoute({ shell }: { shell: ShellData }) {
  return (
    <AppShell shell={shell}>
      <EvalsPage repoUrl={shell.repoUrl} />
    </AppShell>
  );
}
