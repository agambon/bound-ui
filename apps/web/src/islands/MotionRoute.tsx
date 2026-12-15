import { AppShell } from '../components/AppShell';
import { MotionWorkbench } from '../components/motion/MotionWorkbench';
import type { ShellData } from '../lib/shell';

export default function MotionRoute({ shell }: { shell: ShellData }) {
  return (
    <AppShell shell={shell}>
      <MotionWorkbench />
    </AppShell>
  );
}
