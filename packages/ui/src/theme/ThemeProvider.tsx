import { useContext, useState, type ReactNode } from 'react';
import { CSPProvider } from '@base-ui/react/csp-provider';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import type {
  ColorScheme,
  ContrastMode,
  DensityMode,
  Direction,
  MotionMode,
} from '@boundui/contracts/literals';
import { ExplicitDirectionContext, useBoundDirection } from './direction';
import { LinkComponentContext, useLinkComponent, type BoundLinkComponent } from './link-context';
import { PortalContainerContext, usePortalContainer } from './portal-container';
import styles from './ThemeProvider.module.css';

export interface ThemeProviderProps {
  theme?: ColorScheme | undefined;
  contrast?: ContrastMode | undefined;
  density?: DensityMode | undefined;
  motion?: MotionMode | undefined;
  dir?: Direction | undefined;
  scoped?: boolean | undefined;
  linkComponent?: BoundLinkComponent | undefined;
  children: ReactNode;
}

/**
 * Applies color scheme, contrast, density, motion, and reading direction attributes and keeps
 * Base UI from injecting runtime `<style>` tags, which the production `style-src` policy blocks.
 *
 * Whenever a theme, contrast, density, motion, or direction is set, popups portal into a
 * React-owned sibling host that carries the same attributes, so they inherit these tokens and
 * direction instead of the `:root` defaults on `document.body`. Being a sibling, the host escapes
 * clipping boxes, and StrictMode double mounting never leaves orphaned host nodes. Until the host
 * mounts the context holds `null`, which makes Base UI wait rather than portal a first-render
 * popup into the body.
 *
 * The provider always keeps the same wrapper tree shape across all prop combinations so switching
 * `theme`, `contrast`, `density`, `motion`, `dir`, or `linkComponent` between `undefined` and a
 * value never remounts children.
 *
 * Scoped mode also paints the canvas surface so a nested theme reads as a complete preview.
 * When `linkComponent` is provided, internal links inside the subtree render through that adapter;
 * nested providers that omit `linkComponent` or `dir` inherit the nearest ancestor value (including
 * an external Base UI `DirectionProvider`), falling back to `<html dir="...">` when no ancestor
 * sets direction.
 */
export function ThemeProvider({
  theme,
  contrast,
  density,
  motion,
  dir,
  scoped,
  linkComponent,
  children,
}: ThemeProviderProps) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const parentHost = usePortalContainer();
  const inheritedExplicitDir = useContext(ExplicitDirectionContext);
  const inheritedDir = useBoundDirection();
  const inheritedLink = useLinkComponent();
  const explicitDir = dir ?? inheritedExplicitDir;
  const resolvedDir = dir ?? inheritedDir;
  const scopeAttrs = {
    'data-theme': theme,
    'data-contrast': contrast,
    'data-density': density,
    'data-motion': motion,
    dir,
  };
  const needsHost = Object.values(scopeAttrs).some((value) => value !== undefined);

  return (
    <CSPProvider disableStyleElements>
      <ExplicitDirectionContext.Provider value={explicitDir}>
        <DirectionProvider direction={resolvedDir}>
          <PortalContainerContext.Provider value={needsHost ? host : parentHost}>
            <LinkComponentContext.Provider value={linkComponent ?? inheritedLink}>
              <div className={scoped ? styles.scope : styles.root} {...scopeAttrs}>
                {children}
              </div>
            </LinkComponentContext.Provider>
          </PortalContainerContext.Provider>
        </DirectionProvider>
      </ExplicitDirectionContext.Provider>
      {needsHost ? (
        <div
          ref={setHost}
          className={styles.portalHost}
          {...scopeAttrs}
          data-bound-portal-host=""
        />
      ) : null}
    </CSPProvider>
  );
}
