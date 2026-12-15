import { useEffect } from 'react';
import { AppShell } from '../components/AppShell';
import {
  OverviewPage,
  type ButtonSpecs,
  type CheckerPreview,
  type OverviewFacts,
  type PrimaryProof,
} from '../components/OverviewPage';
import type { OverviewIconMap } from '../lib/icon-names';
import type { ShellData } from '../lib/shell';

interface OverviewRouteProps {
  shell: ShellData;
  facts: OverviewFacts;
  proof: PrimaryProof;
  specs: ButtonSpecs;
  checkerPreview: CheckerPreview;
  icons: OverviewIconMap;
}

export default function OverviewRoute({
  shell,
  facts,
  proof,
  specs,
  checkerPreview,
  icons,
}: OverviewRouteProps) {
  // Redirect legacy /?token=... queries to /tokens/?token=... .
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('token')) {
      window.location.replace(`/tokens/${window.location.search}`);
    }
  }, []);

  return (
    <AppShell shell={shell}>
      <OverviewPage
        facts={facts}
        proof={proof}
        specs={specs}
        checkerPreview={checkerPreview}
        icons={icons}
      />
    </AppShell>
  );
}
