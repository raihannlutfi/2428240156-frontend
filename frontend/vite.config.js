import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Permintaan ke /api/* diteruskan ke backend Express (default http://localhost:3000),
// sehingga browser tidak perlu melewati CORS selama pengembangan.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'BACKEND_');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: env.BACKEND_URL || 'http://localhost:3000',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  };
});