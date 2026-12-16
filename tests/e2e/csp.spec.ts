import { expect, test, type Page } from '@playwright/test';
import { CORE_ROUTES, gotoHydrated, productionCsp, productionHeaders, siteUrl } from './helpers';

interface Violation {
  readonly directive: string;
  readonly blocked: string;
  readonly sample: string;
}

// Third party analytics never reach the network in tests; they answer locally with 204.
const THIRD_PARTY = [
  'https://www.googletagmanager.com/**',
  'https://*.google-analytics.com/**',
  'https://*.analytics.google.com/**',
  'https://static.cloudflareinsights.com/**',
  'https://cloudflareinsights.com/**',
];

async function instrument(page: Page): Promise<{ errors: string[] }> {
  const errors: string[] = [];
  for (const pattern of THIRD_PARTY) {
    await page.route(pattern, (route) => route.fulfill({ status: 204, body: '' }));
  }
  await page.addInitScript(() => {
    const store: Violation[] = [];
    (window as unknown as { __cspViolations: Violation[] }).__cspViolations = store;
    document.addEventListener('securitypolicyviolation', (event) => {
      store.push({
        directive: event.violatedDirective,
        blocked: event.blockedURI,
        sample: event.sample,
      });
    });
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  // The checker's lint engine runs in a module worker; its errors never reach the page console.
  page.on('worker', (worker) => {
    worker.on('console', (message) => {
      if (message.type() === 'error') errors.push(`[worker] ${message.text()}`);
    });
  });
  return { errors };
}

function violations(page: Page): Promise<Violation[]> {
  return page.evaluate(
    () => (window as unknown as { __cspViolations: Violation[] }).__cspViolations,
  );
}

test.describe('production Content-Security-Policy', () => {
  test('the test server sends the production headers on pages, workers, and missing routes', async ({
    request,
  }) => {
    const expected = productionHeaders();
    expect(expected['Content-Security-Policy']).toBe(productionCsp());
    const page = await request.get(siteUrl('/'));
    const missing = await request.get(siteUrl('/no-such-page/'));
    const font = await request.get(siteUrl('/fonts/jetbrains-mono-var.woff2'));
    for (const response of [page, missing, font]) {
      for (const [name, value] of Object.entries(expected)) {
        expect(response.headers()[name.toLowerCase()], name).toBe(value);
      }
    }
    expect(missing.status()).toBe(404);
    expect(await missing.text()).toContain('<h1');
  });

  for (const route of [...CORE_ROUTES, '/404.html']) {
    test(`${route} loads with zero CSP violations and zero console errors`, async ({ page }) => {
      const { errors } = await instrument(page);
      await gotoHydrated(page, route);

      if (route === '/create/') {
        await expect(page.getByRole('heading', { name: 'Workspace members' })).toBeVisible();
        await page
          .getByRole('group', { name: 'Curated accent stops' })
          .getByRole('button', { name: 'Indigo' })
          .click();
        await expect(
          page
            .getByRole('group', { name: 'Curated accent stops' })
            .getByRole('button', { name: 'Indigo' }),
        ).toHaveAttribute('aria-pressed', 'true');
      }

      if (route === '/') {
        await page.keyboard.press('ControlOrMeta+k');
        await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Test this button' }).click();
        await expect(page.getByText('Primary button clicked')).toBeVisible();
      }
      if (route === '/tokens/') {
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(
          'Design Tokens and Contrast',
        );
        await expect(page.getByRole('link', { name: 'Open Theme Workbench' })).toBeVisible();
      }
      if (route === '/components/') {
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Components');
      }
      if (route === '/motion/') {
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Motion Choreography');
        await page.getByRole('button', { name: 'Show tokens' }).click();
        await page.getByRole('button', { name: 'Open Dialog' }).click();
        const motionDialog = page.getByRole('dialog', { name: 'Sample dialog' });
        await expect(motionDialog).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(motionDialog).toBeHidden();
        await page.getByTestId('motion-export').getByRole('button').click();
        const exportDialog = page.getByRole('dialog', { name: 'Export motion tokens' });
        await expect(exportDialog).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(exportDialog).toBeHidden();
      }
      if (route === '/checker/') {
        await expect(page.getByRole('status').filter({ hasText: '5 issues' })).toBeVisible();
      }
      if (route === '/components/dialog/') {
        await page.getByRole('button', { name: 'Rename token set' }).click();
        const dialog = page.getByRole('dialog', { name: 'Rename token set' });
        await expect(dialog).toBeVisible();
        await dialog.getByRole('combobox', { name: 'Category' }).focus();
        await page.keyboard.press('ArrowDown');
        await expect(page.getByRole('listbox')).toBeVisible();
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
      }

      expect(await violations(page)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test('Download tokens (JSON) downloads the token file under the policy', async ({ page }) => {
    const { errors } = await instrument(page);
    await gotoHydrated(page, '/tokens/');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download tokens (JSON)' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('tokens.dtcg.json');
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    const json = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
    expect(Object.keys(json).length).toBeGreaterThan(0);
    expect(await violations(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
});
