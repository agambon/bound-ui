import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  resolve: {
    alias: {
      '@bound/ui/base.css': path.resolve(import.meta.dirname, '../../../packages/ui/dist/base.css'),
      '@bound/ui/styles.css': path.resolve(
        import.meta.dirname,
        '../../../packages/ui/dist/styles.css',
      ),
      '@bound/ui': path.resolve(import.meta.dirname, '../../../packages/ui/dist/index.js'),
      '@bound/tokens/tokens.css': path.resolve(
        import.meta.dirname,
        '../../../packages/tokens/dist/tokens.css',
      ),
      '@bound/tokens/motion': path.resolve(
        import.meta.dirname,
        '../../../packages/tokens/dist/motion.js',
      ),
      '@bound/tokens': path.resolve(import.meta.dirname, '../../../packages/tokens/dist/index.js'),
      '@bound/contracts/literals': path.resolve(
        import.meta.dirname,
        '../../../packages/contracts/dist/literals/index.js',
      ),
    },
  },
  server: {
    fs: {
      allow: [path.resolve(import.meta.dirname, '../../..')],
    },
  },
});
