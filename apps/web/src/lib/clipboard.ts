import { useCallback } from 'react';
import { useToast } from '@boundui/ui';

export interface CopyToastMessages {
  readonly successTitle: string;
  readonly successDescription?: string | undefined;
  readonly errorTitle?: string | undefined;
  readonly errorDescription?: string | undefined;
}

/**
 * Copies text to the clipboard with a safe availability check and consistent toast feedback,
 * preventing synchronous throws on non-HTTPS previews or restricted webviews.
 */
export function useCopyToClipboard() {
  const { toast } = useToast();

  return useCallback(
    async (text: string, messages: CopyToastMessages): Promise<boolean> => {
      const errorTitle = messages.errorTitle ?? 'Copy failed';
      const errorDescription =
        messages.errorDescription ?? 'Clipboard access is unavailable in this browser context.';
      const writer = typeof navigator !== 'undefined' ? navigator.clipboard?.writeText : undefined;
      if (typeof writer !== 'function') {
        toast({ title: errorTitle, description: errorDescription, tone: 'danger' });
        return false;
      }
      try {
        await navigator.clipboard.writeText(text);
        toast({
          title: messages.successTitle,
          description: messages.successDescription,
          tone: 'success',
        });
        return true;
      } catch {
        toast({ title: errorTitle, description: errorDescription, tone: 'danger' });
        return false;
      }
    },
    [toast],
  );
}
