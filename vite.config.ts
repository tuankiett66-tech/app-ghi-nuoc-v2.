
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Cau hinh Vite giup Vercel nhan dien plugin React dung cach
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    minify: false
  },
  server: {
    port: 3000,
    host: true,
    hmr: false
  },
  optimizeDeps: {
    entries: ['index.html']
  }
});
