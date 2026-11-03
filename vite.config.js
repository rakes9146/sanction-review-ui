import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// npm run dev: the browser talks to :5173 and Vite forwards /api and /dev to the review service,
// so there is no CORS to configure. In Docker, nginx does the same job (see nginx.conf).
const target = process.env.REVIEW_URL || 'http://localhost:8084';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': target, '/dev': target } },
});
