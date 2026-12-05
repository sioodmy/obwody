import { defineConfig } from 'vite';

/**
 * Builds the Node-side MCP stdio server and CLI from the same pure TypeScript
 * engine that runs in the browser. Output is self-contained ESM.
 */
export default defineConfig({
  logLevel: 'warn',
  build: {
    ssr: true,
    outDir: 'dist-mcp',
    emptyOutDir: true,
    target: 'node20',
    minify: false,
    sourcemap: false,
    rollupOptions: {
      input: {
        server: 'mcp/server.ts',
        cli: 'mcp/cli.ts',
      },
      output: {
        entryFileNames: '[name].mjs',
        chunkFileNames: 'chunks/[name]-[hash].mjs',
      },
    },
  },
  ssr: {
    noExternal: true,
  },
});
