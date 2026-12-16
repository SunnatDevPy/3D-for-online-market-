import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createApi } from './server/api.mjs';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      // the same small server as in server/index.mjs, so that "npm run dev" and "npm run preview" have it too
      name: 'shop-api',
      configureServer(server) {
        const api = createApi();
        server.middlewares.use((req, res, next) => api(req, res) || next());
      },
      configurePreviewServer(server) {
        const api = createApi();
        server.middlewares.use((req, res, next) => api(req, res) || next());
      }
    }
  ],
  server: {
    host: '127.0.0.1',
    port: 5173
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      input: ['index.html', 'admin.html'],
      output: {
        // React and everything built on it stay together: splitting them made the chunks depend on each
        // other in a circle and the built site did not start
        manualChunks: {
          three: ['three'],
          r3f: ['react', 'react-dom', '@react-three/fiber', '@react-three/drei', '@react-three/postprocessing', 'postprocessing']
        }
      }
    }
  }
});
