import { defineConfig } from 'vite';
import revideoPkg from '@revideo/vite-plugin';

const revideo =
  typeof revideoPkg === 'function'
    ? revideoPkg
    : (revideoPkg as { default: typeof revideoPkg }).default;

export default defineConfig({
  plugins: [
    revideo({
      project: process.env.REVIDEO_PROJECT || './src/project.ts',
    }),
  ],
  server: {
    port: 9000,
  },
});
