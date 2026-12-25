import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import packageJson from './package.json' with { type: 'json' };
export default defineConfig({
  plugins: [react()], base: '/native/', publicDir: false,
  define: { __APP_VERSION__: JSON.stringify(packageJson.version) },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  build: { outDir: 'dist-native', sourcemap: false, rolldownOptions: { input: 'native.html' } },
});
