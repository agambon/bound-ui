import type { ReactNode } from 'react';
import { AppShell } from '../components/AppShell';
import type { ShellData } from '../lib/shell';

/** Island root for prose routes: the shell hydrates, the Astro-rendered page body stays static. */
export default function StaticRoute({
  shell,
  children,
}: {
  shell: ShellData;
  children?: ReactNode;
}) {
  return <AppShell shell={shell}>{children}</AppShell>;
}
