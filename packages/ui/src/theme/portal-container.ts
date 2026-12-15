import { createContext, useContext } from 'react';

/**
 * Portal target for popups under the nearest themed ThemeProvider.
 * `undefined`: no themed ancestor, so Base UI portals default to `document.body`.
 * `null`: a themed host exists but has not mounted yet; Base UI waits instead of using the body.
 */
export type PortalContainer = HTMLElement | null | undefined;

export const PortalContainerContext = createContext<PortalContainer>(undefined);

/** Returns the nearest themed portal host, `null` while it mounts, or `undefined` for the body. */
export function usePortalContainer(): PortalContainer {
  return useContext(PortalContainerContext);
}
