/// <reference types="@testing-library/jest-dom/vitest" />
import { StrictMode, type ReactNode } from 'react';
import { cleanup, render, type RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach } from 'vitest';
import { ThemeProvider } from '../src/index';

// Vitest runs without globals, so Testing Library cannot register its own cleanup hook.
afterEach(cleanup);

/** Renders under StrictMode inside the root ThemeProvider, matching how apps mount the system. */
export function renderUi(
  ui: ReactNode,
): RenderResult & { user: ReturnType<typeof userEvent.setup> } {
  const user = userEvent.setup();
  const result = render(
    <StrictMode>
      <ThemeProvider theme="light">{ui}</ThemeProvider>
    </StrictMode>,
  );
  return { ...result, user };
}
