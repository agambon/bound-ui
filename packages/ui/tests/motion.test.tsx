/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Tabs, ToggleGroup } from '../src/index';
import tabsStyles from '../src/components/tabs/Tabs.module.css';
import toggleGroupStyles from '../src/components/toggle-group/ToggleGroup.module.css';
import { renderUi } from './render';

const SRC_DIR = path.resolve(import.meta.dirname, '../src');

function readUiCss(relativePath: string): string {
  return fs.readFileSync(path.join(SRC_DIR, relativePath), 'utf8');
}

function listCssFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listCssFiles(full, out);
    else if (entry.name.endsWith('.css')) out.push(full);
  }
  return out.sort();
}

describe('@boundui/ui motion governance', () => {
  it('replaces all component prefers-reduced-motion media blocks with token-driven cascade', () => {
    const files = listCssFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(20);
    const offenders = files
      .filter((file) => fs.readFileSync(file, 'utf8').includes('prefers-reduced-motion'))
      .map((file) => path.relative(SRC_DIR, file));
    expect(offenders).toEqual([]);
  });

  it('wires ambient loops to nearest-scope motion tokens without raw durations', () => {
    const spinner = readUiCss('components/spinner/Spinner.module.css');
    expect(spinner).toContain('animation: spin var(--bound-duration-spinner) linear infinite;');
    expect(spinner).not.toMatch(/\b700ms\b|\b2s\b/);

    const button = readUiCss('components/button/Button.module.css');
    expect(button).toContain('animation: spin var(--bound-duration-spinner) linear infinite;');
    expect(button).not.toMatch(/\b700ms\b|\b2s\b/);

    const skeleton = readUiCss('components/skeleton/Skeleton.module.css');
    expect(skeleton).toContain(
      'animation: skeletonPulse var(--bound-duration-ambient) var(--bound-ease-in-out) infinite;',
    );
    expect(skeleton).not.toMatch(/\b1\.6s\b/);

    const progress = readUiCss('components/progress/Progress.module.css');
    expect(progress).toContain('/* layout-animation:');
    expect(progress).toContain('var(--bound-duration-ambient)');
    expect(progress).toContain('var(--bound-motion-enabled)');
    expect(progress).not.toMatch(/\b1\.4s\b/);
  });

  it('wires micro-controls, overlays, drawers, and toasts to tiered motion choreography tokens', () => {
    const sw = readUiCss('components/switch/Switch.module.css');
    expect(sw).toContain(
      'translate var(--bound-duration-spring-snappy) var(--bound-ease-spring-snappy)',
    );
    expect(sw).toContain('background-color var(--bound-duration-fast) var(--bound-ease-standard)');

    const tg = readUiCss('components/toggle-group/ToggleGroup.module.css');
    expect(tg).toContain('translate var(--bound-duration-base) var(--bound-ease-standard)');
    expect(tg).not.toContain('--bound-ease-spring');
    expect(tg).toContain('color var(--bound-duration-fast) var(--bound-ease-standard)');
    expect(tg).toContain('/* layout-animation:');

    for (const disclosurePath of [
      'components/accordion/Accordion.module.css',
      'components/collapsible/Collapsible.module.css',
    ]) {
      const css = readUiCss(disclosurePath);
      expect(css).toContain(
        'transition: transform var(--bound-duration-spring-snappy) var(--bound-ease-spring-snappy);',
      );
      expect(css).toContain('/* layout-animation:');
      expect(css).toContain(
        'transition: height var(--bound-duration-base) var(--bound-ease-standard);',
      );
    }

    const popup = readUiCss('styles/popup.module.css');
    expect(popup).toContain('opacity var(--bound-duration-crossfade) var(--bound-ease-enter)');
    expect(popup).toContain('scale var(--bound-duration-fast) var(--bound-ease-enter)');
    expect(popup).toContain('scale: var(--bound-motion-scale-enter);');
    expect(popup).toContain('transition-timing-function: var(--bound-ease-exit);');

    const popover = readUiCss('components/popover/Popover.module.css');
    expect(popover).toContain(
      'scale var(--bound-duration-spring-snappy) var(--bound-ease-spring-snappy)',
    );
    expect(popover).toContain('transition-timing-function: var(--bound-ease-exit);');

    const tooltip = readUiCss('components/tooltip/Tooltip.module.css');
    expect(tooltip).toContain('opacity var(--bound-duration-crossfade) var(--bound-ease-enter)');
    expect(tooltip).toContain('translate: 0 var(--bound-motion-distance-sm);');
    expect(tooltip).toContain('transition-timing-function: var(--bound-ease-exit);');

    const overlay = readUiCss('styles/overlay.module.css');
    expect(overlay).toContain('opacity var(--bound-duration-crossfade) var(--bound-ease-enter)');
    expect(overlay).toContain('translate var(--bound-duration-spring) var(--bound-ease-spring)');
    expect(overlay).toContain('var(--bound-motion-distance-md)');
    expect(overlay).not.toContain('var(--bound-motion-scale-enter)');
    expect(overlay).toContain('transition-timing-function: var(--bound-ease-exit);');

    const drawer = readUiCss('components/drawer/Drawer.module.css');
    expect(drawer).toContain(
      'transition: transform var(--bound-duration-slow) var(--bound-ease-standard);',
    );
    expect(drawer).toContain('transition-duration: var(--bound-duration-base);');
    expect(drawer).toContain('transition-timing-function: var(--bound-ease-exit);');
    expect(drawer).toContain('transition-duration: 0ms;');
    expect(drawer).not.toContain('--bound-ease-spring');

    const toast = readUiCss('components/toast/Toast.module.css');
    expect(toast).toContain('opacity var(--bound-duration-crossfade) var(--bound-ease-enter)');
    expect(toast).toContain('transform var(--bound-duration-spring) var(--bound-ease-spring)');
    expect(toast).toContain('transform: translateY(var(--bound-motion-distance-md));');
    expect(toast).toContain('transition-timing-function: var(--bound-ease-exit);');
    expect(toast).toContain('.toast[data-swiping]');
    expect(toast).toContain('transition-duration: 0ms;');
  });

  it('renders Tabs sliding indicator with zero inline scripts and critically damped track tokens', async () => {
    const tabsCss = readUiCss('components/tabs/Tabs.module.css');
    expect(tabsCss).toContain('var(--active-tab-left)');
    expect(tabsCss).toContain('var(--active-tab-width)');
    expect(tabsCss).toContain('var(--bound-duration-base)');
    expect(tabsCss).toContain('var(--bound-ease-standard)');
    expect(tabsCss).not.toContain('--bound-ease-spring');

    const { container, user } = renderUi(
      <Tabs
        items={[
          { value: 'overview', label: 'Overview', content: 'Overview panel' },
          { value: 'motion', label: 'Motion', content: 'Motion panel' },
        ]}
      />,
    );

    const indicator = container.querySelector(`.${tabsStyles.indicator ?? ''}`);
    expect(indicator).not.toBeNull();
    expect(indicator).toHaveAttribute('role', 'presentation');
    // Never enables renderBeforeHydration, so no inline <script> breaks strict pinned-hash CSP.
    expect(document.querySelectorAll('script')).toHaveLength(0);

    await user.click(screen.getByRole('tab', { name: 'Motion' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Motion panel');
    expect(document.querySelectorAll('script')).toHaveLength(0);
  });

  it('renders ToggleGroup sliding indicator with zero inline scripts and critically damped track tokens', () => {
    const { container } = renderUi(
      <ToggleGroup
        label="Range"
        options={[
          { value: 'day', label: 'Day' },
          { value: 'week', label: 'Week' },
        ]}
        value="day"
        onValueChange={() => undefined}
      />,
    );
    const indicator = container.querySelector(`.${toggleGroupStyles.indicator ?? ''}`);
    expect(indicator).not.toBeNull();
    expect(indicator).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelectorAll('script')).toHaveLength(0);
  });
});
