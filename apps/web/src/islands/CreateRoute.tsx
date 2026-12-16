import type { ShellData } from '../lib/shell';
import { AppShell } from '../components/AppShell';
import { CreatePage } from '../components/CreatePage';

export default function CreateRoute({ shell }: { shell: ShellData }) {
  return (
    <AppShell shell={shell}>
      <CreatePage />
    </AppShell>
  );
}
