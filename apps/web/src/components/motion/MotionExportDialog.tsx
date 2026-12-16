import { useMemo, useState } from 'react';
import { Alert, Button, Dialog, Tabs, Textarea, useToast } from '@boundui/ui';
import type { SpringSolution } from '@boundui/tokens/motion';
import { useCopyToClipboard } from '../../lib/clipboard';
import { downloadTextFile } from '../../lib/download';
import { trackEvent } from '../../lib/track-event';
import { Icon } from '../Icon';
import {
  CSS_EXPORT_NOTE,
  MOTION_TOKEN_COUNT,
  buildStudioCssExport,
  buildStudioDtcgExport,
  buildStudioJsExport,
} from './motion-exports';
import type { StudioGuardrailReport } from './motion-guardrails';
import type { MotionStudioConfig } from './motion-presets';
import styles from './MotionExportDialog.module.css';

export interface MotionExportDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly config: MotionStudioConfig;
  readonly overlaysSolution: SpringSolution;
  readonly controlsSolution: SpringSolution;
  readonly report: StudioGuardrailReport;
}

export function MotionExportDialog({
  open,
  onOpenChange,
  config,
  overlaysSolution,
  controlsSolution,
  report,
}: MotionExportDialogProps) {
  const { toast } = useToast();
  const copyToClipboard = useCopyToClipboard();
  const [tab, setTab] = useState('dtcg');

  const cssCode = useMemo(
    () => buildStudioCssExport(config, overlaysSolution, controlsSolution),
    [config, overlaysSolution, controlsSolution],
  );
  const dtcgCode = useMemo(
    () => buildStudioDtcgExport(config, overlaysSolution, controlsSolution),
    [config, overlaysSolution, controlsSolution],
  );
  const jsCode = useMemo(
    () => buildStudioJsExport(config, overlaysSolution, controlsSolution),
    [config, overlaysSolution, controlsSolution],
  );

  const copyText = (text: string, label: string, format: 'dtcg' | 'css' | 'js') => {
    trackEvent('motion_export', { format, action: 'copy' });
    void copyToClipboard(text, {
      successTitle: `Copied ${label}`,
      errorTitle: 'Copy failed',
      errorDescription: 'Select the snippet in the box below and copy it manually.',
    });
  };

  const downloadDtcg = () => {
    trackEvent('motion_export', { format: 'dtcg', action: 'download' });
    downloadTextFile('motion.tokens.json', `${dtcgCode}\n`);
    if (!report.passed) {
      toast({
        title: 'Downloaded with failing proofs; fix before building.',
        description:
          'This file will fail token build verification until out-of-bounds values are fixed or DEFAULT_MOTION_BOUNDS is updated.',
        tone: 'warning',
      });
      return;
    }
    toast({
      title: 'Downloaded motion.tokens.json',
      description:
        'Run npx @boundui/cli tokens build --motion motion.tokens.json (add --theme bound.theme.json to combine with /create/), or replace packages/tokens/src/protected/motion.tokens.json in a fork.',
      tone: 'success',
    });
  };

  const renderPanel = (
    format: 'dtcg' | 'css' | 'js',
    note: string,
    copyLabel: string,
    textareaLabel: string,
    code: string,
    extraAction?: { readonly label: string; readonly onClick: () => void },
  ) => (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <p className={styles.panelNote}>{note}</p>
        <div className={styles.panelActions}>
          {extraAction ? (
            <Button variant="primary" size="sm" onClick={extraAction.onClick}>
              <Icon name="download" />
              {extraAction.label}
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" onClick={() => copyText(code, copyLabel, format)}>
            <Icon name="copy" />
            {`Copy ${copyLabel}`}
          </Button>
        </div>
      </div>
      <div className={styles.codeArea}>
        <Textarea label={textareaLabel} labelHidden readOnly value={code} rows={14} />
      </div>
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Export motion tokens"
      description="Download motion.tokens.json for @boundui/cli (standalone or layered over bound.theme.json from /create/) or a monorepo fork, or copy CSS and JS/WAAPI tokens."
      footer={{ cancelLabel: 'Close' }}
    >
      <div className={styles.body}>
        {!report.passed ? (
          <Alert tone="warning" title="Configuration fails build-time proofs">
            This motion configuration breaks Bound UI guardrails and will stop the token build until
            you fix it automatically (or update DEFAULT_MOTION_BOUNDS in a fork at
            packages/tokens/src/motion-solver.ts).
          </Alert>
        ) : null}

        <Tabs
          value={tab}
          onValueChange={setTab}
          items={[
            {
              value: 'dtcg',
              label: 'motion.tokens.json',
              content: renderPanel(
                'dtcg',
                `Complete ${MOTION_TOKEN_COUNT}-token W3C DTCG 2025.10 file. Build via CLI with npx @boundui/cli tokens build --motion motion.tokens.json (add --theme bound.theme.json to layer over a /create/ theme). In a monorepo fork, replace packages/tokens/src/protected/motion.tokens.json and run npm run build (CI requires ALLOW_PROTECTED_TOKEN_EDIT=1 or the approved-token-change PR label).`,
                'DTCG JSON',
                'Exported W3C DTCG JSON motion tokens',
                dtcgCode,
                { label: 'Download JSON', onClick: downloadDtcg },
              ),
            },
            {
              value: 'css',
              label: 'CSS (tokens.css)',
              content: renderPanel(
                'css',
                CSS_EXPORT_NOTE,
                'CSS',
                'Exported CSS motion tokens',
                cssCode,
              ),
            },
            {
              value: 'js',
              label: 'JS / Motion',
              content: renderPanel(
                'js',
                'Typed springs, timing constants, and resolveMotionForElement helper for motion/react and WAAPI.',
                'JS snippet',
                'Exported JavaScript motion snippet',
                jsCode,
              ),
            },
          ]}
        />
      </div>
    </Dialog>
  );
}
