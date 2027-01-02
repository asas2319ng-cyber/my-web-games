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
          ],
        },
      },
    },
  },
});
