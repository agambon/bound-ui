import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          environment: 'node',
          include: [
            'packages/tokens/tests/**/*.test.ts',
            'packages/contracts/tests/**/*.test.ts',
            'packages/lint/tests/**/*.test.ts',
            'packages/mcp/tests/**/*.test.ts',
            'packages/cli/tests/**/*.test.ts',
            'scripts/**/*.test.ts',
          ],
        },
      },
      {
        test: {
          name: 'ui',
          environment: 'jsdom',
          setupFiles: ['./vitest.setup.ui.ts'],
          include: ['packages/ui/tests/**/*.test.{ts,tsx}', 'apps/web/tests/**/*.test.{ts,tsx}'],
        },
      },
    ],
  },
});
