import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LINT_RULE_IDS } from '@boundui/contracts/literals';
import { Button, Field, Link, Select, Textarea, ToggleGroup, useToast } from '@boundui/ui';
import { CHECKER_PRESETS, type CheckerPreset } from '../data/checker-presets';
import { useCopyToClipboard } from '../lib/clipboard';
import { trackEvent } from '../lib/track-event';
import type {
  CheckRequest,
  CheckResponse,
  CheckSuccess,
  CheckSyntax,
} from '../workers/checker-protocol';
import {
  CheckerResults,
  FAILURE_COPY,
  MAX_CHECKER_BYTES,
  MAX_CHECKER_KB,
  MAX_SOURCE_LABEL,
  needs,
  plural,
  summarize,
  type CheckNotice,
  type CheckedResult,
  type WorkerFailure,
  type WorkerState,
} from './CheckerResults';
import { Icon } from './Icon';
import styles from './DriftChecker.module.css';

export { MAX_CHECKER_BYTES, MAX_CHECKER_KB };

const DEBOUNCE_MS = 350;
const SPINNER_DELAY_MS = 150;
const CUSTOM_PRESET = 'custom';

const SYNTAX_OPTIONS = [
  { value: 'tsx', label: 'React (TSX)' },
  { value: 'css', label: 'CSS' },
] as const;

interface WorkspaceDraft {
  readonly presetId: string;
  readonly source: string;
}

function presetsFor(syntax: CheckSyntax): readonly CheckerPreset[] {
  return CHECKER_PRESETS.filter((preset) => preset.syntax === syntax);
}

function defaultPresetFor(syntax: CheckSyntax): CheckerPreset {
  const preset = presetsFor(syntax)[0];
  if (!preset) throw new Error(`The code checker needs at least one ${syntax} preset.`);
  return preset;
}

function initialDrafts(): Readonly<Record<CheckSyntax, WorkspaceDraft>> {
  const tsx = defaultPresetFor('tsx');
  const css = defaultPresetFor('css');
  return {
    tsx: { presetId: tsx.id, source: tsx.source },
    css: { presetId: css.id, source: css.source },
  };
}

const PRESET_OPTIONS_BY_SYNTAX: Readonly<
  Record<CheckSyntax, ReadonlyArray<{ readonly value: string; readonly label: string }>>
> = {
  tsx: [
    ...presetsFor('tsx').map((preset) => ({ value: preset.id, label: preset.title })),
    { value: CUSTOM_PRESET, label: 'Your own code' },
  ],
  css: [
    ...presetsFor('css').map((preset) => ({ value: preset.id, label: preset.title })),
    { value: CUSTOM_PRESET, label: 'Your own code' },
  ],
};

/** A check that takes longer than this is treated as stuck and its worker is replaced. */
const WATCHDOG_MS = 4000;
const STARTUP_WATCHDOG_MS = 20_000;

interface CheckInput {
  readonly source: string;
  readonly syntax: CheckSyntax;
}

const utf8 = new TextEncoder();

/**
 * The worker is created on this route only, so the lint core, @babel/parser, and postcss never load
 * on any other page. At most one request is in flight and one waits behind it; a newer request
 * replaces the waiting one, so fast typing never stacks up parses. A watchdog replaces a worker
 * that stops answering.
 */
function useCheckerWorker(initialChecked: CheckedResult | null) {
  const workerRef = useRef<Worker | null>(null);
  const nextId = useRef(0);
  const inFlight = useRef(new Map<number, CheckInput>());
  const queued = useRef<CheckInput | null>(null);
  const watchdog = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const spinnerTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stateRef = useRef<WorkerState>('starting');
  const [state, setStateValue] = useState<WorkerState>('starting');
  const [failure, setFailure] = useState<WorkerFailure>('start');
  const [result, setResult] = useState<CheckedResult | null>(initialChecked);
  const [notice, setNotice] = useState<CheckNotice>(null);
  const [running, setRunning] = useState(false);
  const [slowRunning, setSlowRunning] = useState(false);
  // The last input handed to check(); editor text that differs is still inside the debounce.
  const [requested, setRequested] = useState<CheckInput | null>(null);

  const setState = useCallback((next: WorkerState) => {
    stateRef.current = next;
    setStateValue(next);
  }, []);

  const clearSpinner = useCallback(() => {
    clearTimeout(spinnerTimer.current);
    spinnerTimer.current = undefined;
    setSlowRunning(false);
  }, []);

  const stop = useCallback(() => {
    clearTimeout(watchdog.current);
    clearSpinner();
    workerRef.current?.terminate();
    workerRef.current = null;
    inFlight.current.clear();
    queued.current = null;
    setRunning(false);
  }, [clearSpinner]);

  // The watchdog in dispatch respawns the worker, and spawn's listeners call dispatch, so one of
  // the two has to be reached through a ref.
  const spawnRef = useRef<(initial?: CheckInput) => void>(() => undefined);

  const dispatch = useCallback(
    (input: CheckInput) => {
      const worker = workerRef.current;
      if (!worker) return;
      nextId.current += 1;
      const request: CheckRequest = { id: nextId.current, ...input };
      inFlight.current.set(request.id, input);
      setRunning(true);
      if (spinnerTimer.current === undefined) {
        spinnerTimer.current = setTimeout(() => setSlowRunning(true), SPINNER_DELAY_MS);
      }
      worker.postMessage(request);
      clearTimeout(watchdog.current);
      // The first request also waits for the worker chunk to download, so it gets a longer budget.
      const budget = stateRef.current === 'ready' ? WATCHDOG_MS : STARTUP_WATCHDOG_MS;
      watchdog.current = setTimeout(() => {
        // stop() clears the queue, so read it first. A newer edit waiting behind the stuck check
        // means the stuck text is already stale: run the newer edit on a fresh worker instead.
        const pending = queued.current;
        stop();
        if (pending) {
          spawnRef.current(pending);
          return;
        }
        setNotice({ kind: 'timed-out', seconds: budget / 1000 });
        spawnRef.current();
      }, budget);
    },
    [stop],
  );

  const spawn = useCallback(
    (initial?: CheckInput) => {
      setState('starting');
      const worker = new Worker(new URL('../workers/checker.worker.ts', import.meta.url), {
        type: 'module',
        name: 'drift-checker',
      });
      workerRef.current = worker;
      const fail = () => {
        const kind: WorkerFailure = stateRef.current === 'starting' ? 'start' : 'run';
        stop();
        setFailure(kind);
        setState('failed');
      };
      worker.addEventListener('message', (event: MessageEvent<CheckResponse>) => {
        const input = inFlight.current.get(event.data.id);
        if (!input) return;
        inFlight.current.delete(event.data.id);
        clearTimeout(watchdog.current);
        setState('ready');
        const next = queued.current;
        queued.current = null;
        // A newer edit is waiting, so this answer is already stale: run the newer one instead.
        if (next) {
          dispatch(next);
          return;
        }
        setResult({
          response: event.data,
          checkedSource: input.source,
          checkedSyntax: input.syntax,
        });
        setRunning(false);
        clearSpinner();
      });
      worker.addEventListener('error', fail);
      worker.addEventListener('messageerror', fail);
      if (initial) dispatch(initial);
    },
    [clearSpinner, dispatch, setState, stop],
  );

  useEffect(() => {
    spawnRef.current = spawn;
    spawn();
    return stop;
  }, [spawn, stop]);

  const check = useCallback(
    (source: string, syntax: CheckSyntax) => {
      setRequested({ source, syntax });
      if (stateRef.current === 'failed') return;
      if (utf8.encode(source).length > MAX_CHECKER_BYTES) {
        queued.current = null;
        setNotice({ kind: 'too-large' });
        return;
      }
      setNotice(null);
      if (inFlight.current.size > 0) {
        queued.current = { source, syntax };
        return;
      }
      dispatch({ source, syntax });
    },
    [dispatch],
  );

  const retry = useCallback(
    (source: string, syntax: CheckSyntax) => {
      stop();
      setNotice(null);
      spawn();
      check(source, syntax);
    },
    [check, spawn, stop],
  );

  return { state, failure, result, notice, running, slowRunning, requested, check, retry };
}

export interface DriftCheckerProps {
  readonly initialResult?: CheckSuccess | null | undefined;
}

export function DriftChecker({ initialResult = null }: DriftCheckerProps = {}) {
  const { toast } = useToast();
  const copyToClipboard = useCopyToClipboard();
  const [initialChecked] = useState<CheckedResult | null>(() => {
    if (!initialResult) return null;
    const tsx = defaultPresetFor('tsx');
    return {
      response: initialResult,
      checkedSource: tsx.source,
      checkedSyntax: 'tsx',
    };
  });
  const { state, failure, result, notice, running, slowRunning, requested, check, retry } =
    useCheckerWorker(initialChecked);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const [syntax, setSyntax] = useState<CheckSyntax>('tsx');
  const [drafts, setDrafts] =
    useState<Readonly<Record<CheckSyntax, WorkspaceDraft>>>(initialDrafts);
  const [debounced, setDebounced] = useState(false);
  const [tab, setTab] = useState('diagnostics');

  const activeDraft = drafts[syntax];
  const { presetId, source } = activeDraft;

  const updateDraft = (targetSyntax: CheckSyntax, next: WorkspaceDraft) => {
    setDrafts((currentDrafts) => ({ ...currentDrafts, [targetSyntax]: next }));
  };

  useEffect(() => {
    if (!debounced) {
      check(source, syntax);
      return;
    }
    const timer = setTimeout(() => check(source, syntax), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [source, syntax, debounced, check]);

  const selectPreset = (id: string) => {
    if (id === CUSTOM_PRESET) {
      updateDraft(syntax, { presetId: CUSTOM_PRESET, source });
      return;
    }
    const preset = CHECKER_PRESETS.find((entry) => entry.id === id && entry.syntax === syntax);
    if (!preset) return;
    setDebounced(false);
    updateDraft(syntax, { presetId: preset.id, source: preset.source });
    setTab('diagnostics');
  };

  const editSource = (next: string) => {
    setDebounced(true);
    updateDraft(syntax, { presetId: CUSTOM_PRESET, source: next });
  };

  const selectSyntax = (value: string) => {
    if ((value !== 'tsx' && value !== 'css') || value === syntax) return;
    setDebounced(false);
    // If the user just cleared the editor to paste code and switches language before pasting,
    // keep the target editor blank unless they already have a custom draft waiting there.
    if (
      presetId === CUSTOM_PRESET &&
      source.trim() === '' &&
      drafts[value].presetId !== CUSTOM_PRESET
    ) {
      updateDraft(value, { presetId: CUSTOM_PRESET, source: '' });
    }
    setSyntax(value);
    setTab('diagnostics');
  };

  const checkInOtherSyntax = () => {
    const other: CheckSyntax = syntax === 'tsx' ? 'css' : 'tsx';
    setDebounced(false);
    updateDraft(other, { presetId: CUSTOM_PRESET, source });
    setSyntax(other);
    setTab('diagnostics');
  };

  const clearSource = () => {
    setDebounced(false);
    updateDraft(syntax, { presetId: CUSTOM_PRESET, source: '' });
    setTab('diagnostics');
    editorRef.current?.focus();
  };

  const copy = (text: string, what: string) => {
    void copyToClipboard(text, {
      successTitle: `Copied ${what}`,
      errorDescription: 'Select the text and copy it manually.',
    });
  };

  const resultMatchesEditor = result?.checkedSource === source && result.checkedSyntax === syntax;
  const awaitingCheck = running || requested?.source !== source || requested.syntax !== syntax;
  // A failed worker, a refused or timed out check, or an answer for other text describes nothing in
  // the editor. Mid edit the previous answer stays up until the new one arrives, so typing never
  // blanks the findings.
  const resultIsCurrent =
    result !== null &&
    state !== 'failed' &&
    notice === null &&
    (resultMatchesEditor || awaitingCheck);
  const current = resultIsCurrent ? result : null;
  const response = current?.response ?? null;
  const success = response?.ok ? response : null;
  const diagnostics = useMemo(() => success?.diagnostics ?? [], [success]);
  // The suggested fix replaces the whole editor, so it only applies to the text it was computed from.
  const fixIsCurrent = resultIsCurrent && !running && resultMatchesEditor;

  const status =
    state === 'failed'
      ? FAILURE_COPY[failure].title
      : notice?.kind === 'too-large'
        ? `Code is over the ${MAX_SOURCE_LABEL} limit`
        : notice?.kind === 'timed-out'
          ? 'The check timed out and the checker restarted.'
          : !response
            ? 'Starting the checker'
            : response.ok
              ? summarize(response.diagnostics)
              : 'Could not read this code';

  const runCheck = () => {
    trackEvent('checker_run', { syntax });
    if (state === 'failed') retry(source, syntax);
    else check(source, syntax);
  };

  const applyFix = () => {
    if (!success || !fixIsCurrent) return;
    trackEvent('checker_apply_fix', { syntax });
    setDebounced(false);
    updateDraft(syntax, { presetId: CUSTOM_PRESET, source: success.output });
    toast({
      title: `Applied ${plural(success.appliedCount, 'fix', 'fixes')}`,
      description: success.remaining.length
        ? `${plural(success.remaining.length, 'issue')} still ${needs(success.remaining.length)} a manual change.`
        : 'All issues are fixed.',
      tone: 'success',
    });
    setTab('diagnostics');
  };

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Code Checker</h1>
        <p className={styles.lead}>
          {`Paste React or CSS code to run all ${LINT_RULE_IDS.length} rules locally in your browser: hardcoded colors, off-scale spacing, arbitrary motion, layout animations, missing reduced-motion guards, plain HTML controls like `}
          <code>&lt;button&gt;</code>
          {
            ', arbitrary z-index, raw vh, physical directions, and arbitrary breakpoints. The same rule engine behind the ESLint and Stylelint plugins and MCP server runs locally, so your code never leaves your machine. '
          }
          <Link href="/docs/#linting">Wire these rules into ESLint, Stylelint, and CI</Link>.
        </p>
      </header>

      <div className={styles.split}>
        <section className={styles.editorPane} aria-labelledby="checker-source-heading">
          <h2 id="checker-source-heading" className={styles.paneTitle}>
            Code to check
          </h2>
          <div className={styles.controls}>
            <div className={styles.syntax}>
              <span className={styles.controlLabel} aria-hidden="true">
                Language
              </span>
              <ToggleGroup
                label="Language"
                options={SYNTAX_OPTIONS}
                value={syntax}
                onValueChange={selectSyntax}
              />
            </div>
            <div className={styles.preset}>
              <Select
                label="Example"
                options={PRESET_OPTIONS_BY_SYNTAX[syntax]}
                value={presetId}
                onValueChange={selectPreset}
              />
            </div>
          </div>
          <div className={styles.editor}>
            <Field description="Re-checks automatically after you pause typing.">
              <Textarea
                ref={editorRef}
                label="Code"
                value={source}
                onValueChange={editSource}
                rows={24}
              />
            </Field>
          </div>
          <div className={styles.actions}>
            <Button loading={slowRunning} onClick={runCheck}>
              <Icon name="play" />
              Check code
            </Button>
            <Button variant="ghost" disabled={source.length === 0} onClick={clearSource}>
              Clear
            </Button>
            <p className={styles.status} role="status">
              {status}
            </p>
          </div>
        </section>

        <CheckerResults
          state={state}
          failure={failure}
          notice={notice}
          current={current}
          response={response}
          success={success}
          diagnostics={diagnostics}
          resultIsCurrent={resultIsCurrent}
          fixIsCurrent={fixIsCurrent}
          tab={tab}
          syntax={syntax}
          onTabChange={setTab}
          onRetry={() => retry(source, syntax)}
          onApplyFix={applyFix}
          onCopyJson={(json) => copy(json, 'JSON')}
          onCheckInOtherSyntax={checkInOtherSyntax}
        />
      </div>
    </div>
  );
}
