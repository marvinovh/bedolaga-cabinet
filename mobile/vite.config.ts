import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import autoprefixer from 'autoprefixer';
import tailwindcss from 'tailwindcss';
import { defineConfig } from 'vite';
import tailwind from '../tailwind.config.js';

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  root: path('.'),
  base: '/mobile/',
  publicDir: path('../public'),
  plugins: [react()],
  resolve: { alias: { '@': path('../src') } },
  css: {
    postcss: {
      plugins: [
        tailwindcss({
          ...tailwind,
          content: [path('./*.tsx'), path('../src/components/{primitives/Switch,ui}/**/*.tsx')],
        }),
        autoprefixer(),
      ],
    },
  },
  experimental: {
    renderBuiltUrl: (filename, { type }) => (type === 'public' ? `/${filename}` : undefined),
  },
  build: {
    outDir: path('../dist/mobile'),
    copyPublicDir: false,
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'motion', test: /(?:framer-motion|motion-dom|motion-utils)/ }],
        },
      },
    },
  },
});
