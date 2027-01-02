import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules\/(react|react-dom|scheduler)/,
              priority: 20,
            },
            {
              name: 'vendor-libs',
              test: /node_modules\/(zod|zustand|idb|lucide-react)/,
              priority: 15,
            },
            {
              name: 'dialogue-banks',
              test: /src\/data\/definitions\/dialogueBanks/,
              priority: 10,
            },
            {
              name: 'sim-economy',
              test: /src\/simulation\/economy|src\/data\/definitions\/items/,
              priority: 9,
            },
            {
              name: 'sim-family',
              test: /src\/simulation\/family/,
              priority: 9,
            },
            {
              name: 'sim-ecosystem',
              test: /src\/simulation\/ecosystem/,
              priority: 9,
            },
            {
              name: 'sim-animals',
              test: /src\/simulation\/animals/,
              priority: 9,
            },
            {
              name: 'data-magic',
              test: /src\/data\/definitions\/(spells|magicWeapons|grimoires)/,
              priority: 10,
            },
            {
              name: 'sim-magic',
              test: /src\/simulation\/magic/,
              priority: 9,
            },
          ],
        },
      },
    },
  },
});
