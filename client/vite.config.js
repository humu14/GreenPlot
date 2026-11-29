import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// API runs on port 1683 (last four digits of student ID 23301683)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:1683',
      '/uploads': 'http://127.0.0.1:1683',
    },
  },
})
