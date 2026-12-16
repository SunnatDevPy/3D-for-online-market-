import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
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
