import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const API = process.env.VITE_API_TARGET || 'http://127.0.0.1:8787';
const ADMIN_PATH = (process.env.ADMIN_PATH || 'admin').trim().toLowerCase();

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, __dirname, '');
  const publicOrigin = (env.PUBLIC_ORIGIN || 'http://localhost:5173').replace(/\/+$/, '');
  return {
    plugins: [
      react(),
      {
        name: 'ulsavam-public-origin',
        // Dev only: the API substitutes the placeholders at runtime when serving the
        // built index.html, so production builds keep them intact.
        transformIndexHtml(html) {
          if (command !== 'serve') return html;
          return html
            .replace(/__PUBLIC_ORIGIN__/g, publicOrigin)
            .replace('<!--__ADMIN_META__-->', `<meta name="ulsavam-admin" content="${ADMIN_PATH}" />`);
        },
      },
    ],
    resolve: {
      alias: { '@': path.resolve(__dirname, 'src') },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': { target: API, changeOrigin: false },
        '/media': { target: API, changeOrigin: false },
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      chunkSizeWarningLimit: 1400,
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
            three: ['three', '@react-three/fiber', '@react-three/drei'],
            leaflet: ['leaflet', 'leaflet.markercluster'],
            charts: ['recharts'],
          },
        },
      },
    },
  };
});
