import type { ReactNode } from 'react';
import type { ComponentId } from '@boundui/contracts/literals';
import { ACTION_PREVIEWS } from './catalog-previews/ActionPreviews';
import { FORM_PREVIEWS } from './catalog-previews/FormPreviews';
import { OVERLAY_PREVIEWS } from './catalog-previews/OverlayPreviews';
import { SURFACE_PREVIEWS } from './catalog-previews/SurfacePreviews';

/**
 * Miniature preview for each governed component.
 * Inline components render real @boundui/ui elements; floating overlays render static open-state
 * frames built strictly from --bound-* tokens so every card updates live across Light, Dark, and High contrast.
 */
const PREVIEWS: Readonly<Record<ComponentId, () => ReactNode>> = {
  ...ACTION_PREVIEWS,
  ...FORM_PREVIEWS,
  ...OVERLAY_PREVIEWS,
  ...SURFACE_PREVIEWS,
};

export function CatalogPreview({ id }: { id: ComponentId }) {
  return PREVIEWS[id]();
}
