import { defineConfig } from 'vite';
import revideo from '@revideo/vite-plugin';

export default defineConfig({
  plugins: [
    revideo({
      project: './src/project.ts',
    }),
  ],
  server: {
    port: 9000,
  },
});
