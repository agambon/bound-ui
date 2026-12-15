export type AnalyticsEventName =
  | 'newsletter_signup'
  | 'token_export'
  | 'brand_accent_export'
  | 'motion_export'
  | 'motion_remediate'
  | 'motion_copy_link'
  | 'checker_run'
  | 'checker_apply_fix';

/**
 * Emits a lightweight anonymous custom event to GA4 when active on production.
 * Never pass user-pasted code, personal emails, or free-text input in params.
 */
export function trackEvent(
  name: AnalyticsEventName,
  params?: Readonly<Record<string, string | number | boolean>>,
): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  window.gtag('event', name, params);
}
