import React, { Component, type ReactNode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { ColorScheme, ContrastMode, MotionMode } from '@bound/contracts/literals';

const modules = import.meta.glob('../outputs/*/*/Component.tsx');

class EvalErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return <pre data-eval-error="runtime">{this.state.error.message}</pre>;
    }
    return this.props.children;
  }
}

interface LoadedState {
  Component: React.ComponentType;
  BoundProviders: {
    ThemeProvider: React.ComponentType<{
      theme: ColorScheme;
      contrast: ContrastMode;
      motion: MotionMode;
      children: ReactNode;
    }>;
    ToastProvider: React.ComponentType<{ children: ReactNode }>;
  } | null;
}

function HarnessApp() {
  const params = new URLSearchParams(window.location.search);
  const arm = params.get('arm') ?? 'baseline';
  const task = params.get('task') ?? 'ops-alert-table';
  const theme = (params.get('theme') ?? 'light') as ColorScheme;
  const contrast = (params.get('contrast') ?? 'standard') as ContrastMode;
  const motion = (params.get('motion') ?? 'reduced') as MotionMode;

  const [loaded, setLoaded] = useState<LoadedState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-contrast', contrast);
    document.documentElement.setAttribute('data-motion', motion);
    document.body.style.margin = '0';

    let active = true;
    async function boot() {
      let providers: LoadedState['BoundProviders'] = null;
      if (arm !== 'unprimed') {
        await import('@bound/tokens/tokens.css');
        await import('@bound/ui/base.css');
        await import('@bound/ui/styles.css');
        document.body.style.background = 'var(--bound-surface-canvas)';
        document.body.style.color = 'var(--bound-text-primary)';
        document.body.style.fontFamily = 'var(--bound-font-sans)';
        if (arm !== 'baseline') {
          const ui = await import('@bound/ui');
          providers = {
            ThemeProvider: ui.ThemeProvider,
            ToastProvider: ui.ToastProvider,
          };
        }
      } else {
        // Standalone unprimed host: basic system font + theme canvas ground, zero Bound CSS.
        document.body.style.fontFamily =
          'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        document.body.style.background = theme === 'dark' ? '#0f172a' : '#ffffff';
        document.body.style.color = theme === 'dark' ? '#f8fafc' : '#0f172a';
      }

      const key = `../outputs/${arm}/${task}/Component.tsx`;
      const loader = modules[key];
      if (!loader) {
        throw new Error(`Missing output module: ${key}`);
      }
      const mod = (await loader()) as Record<string, unknown>;
      const candidate = mod.default ?? Object.values(mod).find((v) => typeof v === 'function');
      if (typeof candidate !== 'function') {
        throw new Error(`No React component export found in ${key}`);
      }
      if (active) {
        setLoaded({ Component: candidate as React.ComponentType, BoundProviders: providers });
      }
    }

    boot().catch((err: unknown) => {
      if (active) setLoadError(err instanceof Error ? err.message : String(err));
    });

    return () => {
      active = false;
    };
  }, [arm, task, theme, contrast, motion]);

  if (loadError) {
    return <pre data-eval-error="load">{loadError}</pre>;
  }
  if (!loaded) {
    return <div data-eval-status="loading">Loading...</div>;
  }

  const TargetComponent = loaded.Component;
  const hostStyle: React.CSSProperties =
    arm === 'unprimed'
      ? { minHeight: '100dvh', padding: '1rem' }
      : {
          minHeight: '100dvh',
          padding: '1rem',
          background: 'var(--bound-surface-canvas)',
          color: 'var(--bound-text-primary)',
        };

  if (!loaded.BoundProviders) {
    return (
      <EvalErrorBoundary>
        <main
          data-eval-ready="true"
          data-theme={theme}
          data-contrast={contrast}
          data-motion={motion}
          style={hostStyle}
        >
          <TargetComponent />
        </main>
      </EvalErrorBoundary>
    );
  }

  const { ThemeProvider, ToastProvider } = loaded.BoundProviders;
  return (
    <EvalErrorBoundary>
      <ThemeProvider theme={theme} contrast={contrast} motion={motion}>
        <ToastProvider>
          <main data-eval-ready="true" style={hostStyle}>
            <TargetComponent />
          </main>
        </ToastProvider>
      </ThemeProvider>
    </EvalErrorBoundary>
  );
}

createRoot(document.getElementById('root')!).render(<HarnessApp />);
