import { defineConfig } from 'vite';
import { builtinModules } from 'node:module';

const nodeBuiltins = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
]);

export default defineConfig({
  build: {
    target: 'node20',
    outDir: 'dist-training',
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      input: {
        generate_dataset: 'training/generate_dataset.ts',
      },
      external: (id) => nodeBuiltins.has(id),
      output: {
        format: 'es',
        entryFileNames: '[name].mjs',
      },
    },
  },
});
