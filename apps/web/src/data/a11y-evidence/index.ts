import evidenceJson from './evidence.json';

/**
 * Recorded Chromium `forced-colors: active` screenshots. The capture script writes `.webp` files to
 * `apps/web/public/a11y-evidence/` and one entry per palette here; the Docs accessibility section
 * renders them directly.
 */
export interface ForcedColorsCapture {
  readonly palette: 'light' | 'dark';
  /** Root relative path under /a11y-evidence/, served from public/. */
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly browser: string;
  /** ISO 8601 date of the capture run. */
  readonly capturedAt: string;
}

export const FORCED_COLORS_CAPTURES = (evidenceJson as { captures: unknown[] })
  .captures as readonly ForcedColorsCapture[];
