import type { ReactNode } from 'react';
import { AppShell } from '../components/AppShell';
import { DriftChecker } from '../components/DriftChecker';
import type { ShellData } from '../lib/shell';
import type { CheckSuccess } from '../workers/checker-protocol';

export default function CheckerRoute({
  shell,
  initialResult,
  children,
}: {
  shell: ShellData;
  initialResult?: CheckSuccess | null | undefined;
  children?: ReactNode;
}) {
  return (
    <AppShell shell={shell}>
      <DriftChecker initialResult={initialResult} />
      {children}
    </AppShell>
  );
}
