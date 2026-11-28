import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        //target: 'http://localhost:3001',
        target: "https://inboxpilot-backend-44ov.onrender.com",
        changeOrigin: true,
      },
      "/auth": {
        //target: "http://localhost:3001",
        target: "https://inboxpilot-backend-44ov.onrender.com",
        changeOrigin: true,
      },
    },
  },
});
