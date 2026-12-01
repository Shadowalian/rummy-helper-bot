import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';

// `--mode artifact` builds one self-contained HTML file with React loaded from cdnjs.
export default defineConfig(({ mode }) => {
  if (mode !== 'artifact') return { plugins: [react()] };
  return {
    plugins: [react(), viteSingleFile()],
    resolve: {
      alias: { 'react/jsx-runtime': fileURLToPath(new URL('./src/shims/jsx-runtime.ts', import.meta.url)) },
    },
    build: {
      outDir: 'dist-artifact',
      rollupOptions: {
        external: ['react', 'react-dom', 'react-dom/client'],
        output: {
          format: 'iife',
          globals: { react: 'React', 'react-dom': 'ReactDOM', 'react-dom/client': 'ReactDOM' },
        },
      },
    },
  };
});
