const OBJECT_URL_REVOKE_DELAY_MS = 30_000;

/**
 * Triggers a client-side file download with a delayed object URL revoke so Safari and slower
 * download handoffs finish reading the blob before the URL is freed.
 */
export function downloadTextFile(
  filename: string,
  text: string,
  mime = 'application/json;charset=utf-8',
): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), OBJECT_URL_REVOKE_DELAY_MS);
}
